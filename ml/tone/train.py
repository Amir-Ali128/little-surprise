"""Train the student encoder (multi-task: tone CE on labeled rows + cosine distillation on all text).

Usage: python ml/tone/train.py [--epochs 8] [--seed 13]
Outputs ml/data/tone/student.pt and ml/evaluation/tone_train_log.json (per-epoch train/val losses).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import f1_score

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUCKETS, DATA, EVAL, encode, pad_batch  # noqa: E402
from model import StudentEncoder  # noqa: E402

D = DATA / "tone"


def encode_all(texts):
    return [encode(t) for t in texts]


def batches(n, bs, rng):
    idx = rng.permutation(n)
    for i in range(0, n, bs):
        yield idx[i : i + bs]


def to_tensors(enc, idx):
    arr, lengths = pad_batch([enc[i] for i in idx])
    return torch.from_numpy(arr), torch.from_numpy(lengths)


@torch.no_grad()
def evaluate(model, enc, y, teacher, bs=256):
    model.eval()
    probs, embs = [], []
    for i in range(0, len(enc), bs):
        ids, lengths = to_tensors(enc, range(i, min(len(enc), i + bs)))
        logits, emb, _ = model(ids, lengths)
        probs.append(torch.softmax(logits, -1)[:, 1].numpy())
        embs.append(emb.numpy())
    p = np.concatenate(probs)
    e = np.concatenate(embs)
    ce = float(-np.mean(np.log(np.where(y == 1, p, 1 - p).clip(1e-7))))
    cos = float(np.mean(np.sum(e * teacher, axis=1)))
    f1 = float(f1_score(y, (p > 0.5).astype(int), average="macro"))
    return {"tone_ce": ce, "distill_loss": 1 - cos, "macro_f1": f1}, p, e


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--seed", type=int, default=13)
    ap.add_argument("--bs", type=int, default=128)
    ap.add_argument("--lr", type=float, default=1.5e-3)
    ap.add_argument("--dropout", type=float, default=0.4)
    ap.add_argument("--alpha", type=float, default=1.0, help="weight of distillation loss")
    ap.add_argument("--patience", type=int, default=3)
    args = ap.parse_args()
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    torch.set_num_threads(int(__import__('os').environ.get('TRAIN_THREADS', '2')))

    train = pd.read_parquet(D / "train.parquet")
    val = pd.read_parquet(D / "val.parquet")
    distill = pd.read_parquet(D / "distill.parquet")
    T_train = np.load(D / "teacher_train.npy")
    T_val = np.load(D / "teacher_val.npy")
    T_dist = np.load(D / "teacher_distill.npy")

    # labeled rows first, then the unlabeled distillation rows (y = -1)
    train_text = set(train.text)
    extra = distill[~distill.text.isin(train_text)].reset_index(drop=True)
    extra_T = T_dist[~distill.text.isin(train_text).values]
    texts = train.text.astype(str).tolist() + extra.text.astype(str).tolist()
    y = np.concatenate([train.y.values, -np.ones(len(extra), dtype=np.int64)])
    teach = np.concatenate([T_train, extra_T]).astype(np.float32)
    # sqrt-balanced language weights: lifts the small EN/FA sets without making each
    # of their rows count ~18x (run 1 used full balancing and over-fitted them).
    lang_w = train.lang.map(lambda l: np.sqrt(len(train) / (3 * (train.lang == l).sum()))).values
    lang_w = lang_w / lang_w.mean()
    w = np.concatenate([lang_w, np.zeros(len(extra))]).astype(np.float32)

    t0 = time.time()
    enc = encode_all(texts)
    enc_val = encode_all(val.text.astype(str).tolist())
    print(f"tokenised {len(enc)} + {len(enc_val)} in {time.time() - t0:.0f}s", flush=True)

    model = StudentEncoder(BUCKETS, dropout=args.dropout)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-2)
    steps = args.epochs * ((len(enc) + args.bs - 1) // args.bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=args.lr, total_steps=steps, pct_start=0.1)
    ce = torch.nn.CrossEntropyLoss(reduction="none")
    log, best, bad = [], None, 0
    for epoch in range(1, args.epochs + 1):
        model.train()
        tl = {"tone_ce": 0.0, "distill_loss": 0.0, "n_lab": 0, "n": 0}
        t0 = time.time()
        for idx in batches(len(enc), args.bs, rng):
            ids, lengths = to_tensors(enc, idx)
            yb = torch.from_numpy(y[idx])
            wb = torch.from_numpy(w[idx])
            tb = torch.from_numpy(teach[idx])
            logits, emb, _ = model(ids, lengths)
            lab = yb >= 0
            l_tone = (ce(logits[lab], yb[lab]) * wb[lab]).sum() / wb[lab].sum().clamp(min=1e-6) if lab.any() else logits.sum() * 0
            l_dist = (1 - (emb * tb).sum(-1)).mean()
            loss = l_tone + args.alpha * l_dist
            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            tl["tone_ce"] += float(l_tone.detach()) * int(lab.sum())
            tl["n_lab"] += int(lab.sum())
            tl["distill_loss"] += float(l_dist.detach()) * len(idx)
            tl["n"] += len(idx)
            if (tl["n"] // args.bs) % 50 == 0:
                print(f"  epoch {epoch} step {tl['n'] // args.bs} {time.time() - t0:.0f}s", flush=True)
        train_m = {"tone_ce": tl["tone_ce"] / max(1, tl["n_lab"]), "distill_loss": tl["distill_loss"] / tl["n"]}
        val_m, _, _ = evaluate(model, enc_val, val.y.values, T_val)
        score = val_m["macro_f1"] - val_m["distill_loss"]
        log.append({"epoch": epoch, "train": train_m, "val": val_m, "seconds": time.time() - t0})
        print(json.dumps(log[-1]), flush=True)
        if best is None or score > best[0]:
            best = (score, epoch)
            bad = 0
            torch.save({"state": model.state_dict(), "args": vars(args), "epoch": epoch}, D / "student.pt")
        else:
            bad += 1
            if bad >= args.patience:
                break
    EVAL.mkdir(parents=True, exist_ok=True)
    (EVAL / "tone_train_log.json").write_text(
        json.dumps({"args": vars(args), "best_epoch": best[1], "selection": "max(val macro-F1 - val distill loss)", "epochs": log}, indent=1)
    )


if __name__ == "__main__":
    main()
