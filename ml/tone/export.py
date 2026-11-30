"""Export, quantize, evaluate and fixture the student encoder.

python ml/tone/export.py
  -> public/models/tone/{model.onnx, meta.json}
  -> public/models/recommend/neighbors.json  (teacher-space nearest neighbours of every message)
  -> ml/evaluation/tone_metrics.json, docs/ml/tone_confusion.png, docs/ml/tone_loss.png
  -> tests/fixtures/tone/onnx_cases.json (Python ONNX outputs for the TS parity test)

All numbers are computed here from the held-out test split; nothing is typed in by hand.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BUCKETS, DATA, DOCS, EVAL, FIXTURES, MAX_FEATS, PUBLIC_MODELS, TOKENIZER_VERSION, encode, load_messages, pad_batch  # noqa: E402
from model import ExportWrapper, StudentEncoder  # noqa: E402

D = DATA / "tone"
OUT = PUBLIC_MODELS / "tone"
REC = PUBLIC_MODELS / "recommend"


def report(y, p) -> dict:
    pr, rc, f1, sup = precision_recall_fscore_support(y, p, labels=[0, 1], zero_division=0)
    return {
        "n": int(len(y)),
        "accuracy": float(accuracy_score(y, p)),
        "macro_f1": float(f1_score(y, p, average="macro", zero_division=0)),
        "per_class": {n: {"precision": float(pr[i]), "recall": float(rc[i]), "f1": float(f1[i]), "support": int(sup[i])} for i, n in enumerate(["heavy", "soft"])},
        "confusion_matrix": confusion_matrix(y, p, labels=[0, 1]).tolist(),
    }


def ids_for(text: str) -> np.ndarray:
    arr, _ = pad_batch([encode(text)])
    return arr


def run_onnx(sess, texts):
    probs, embs, times = [], [], []
    for t in texts:
        x = ids_for(t)
        t0 = time.perf_counter()
        p, e, _ = sess.run(None, {"ids": x})
        times.append(time.perf_counter() - t0)
        probs.append(p[0])
        embs.append(e[0])
    return np.array(probs), np.array(embs), times


def main() -> None:
    import onnxruntime as ort
    from onnxruntime.quantization import QuantType, quantize_dynamic

    ck = torch.load(D / "student.pt")
    model = StudentEncoder(BUCKETS)
    model.load_state_dict(ck["state"])
    model.eval()
    OUT.mkdir(parents=True, exist_ok=True)
    fp32 = D / "student_fp32.onnx"
    torch.onnx.export(
        ExportWrapper(model),
        torch.from_numpy(ids_for("örnek bir cümle")),
        str(fp32),
        input_names=["ids"],
        output_names=["probs", "embedding", "attention"],
        dynamic_axes={"ids": {1: "tokens"}, "attention": {1: "tokens"}},
        opset_version=17,
        dynamo=False,
    )
    model.eval()  # torch.onnx.export restores the wrapper's (train) mode afterwards
    int8 = D / "student_int8.onnx"
    quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gather", "LSTM", "Gemm"])

    so = ort.SessionOptions()
    so.intra_op_num_threads = 1
    s32 = ort.InferenceSession(str(fp32), so, providers=["CPUExecutionProvider"])
    s8 = ort.InferenceSession(str(int8), so, providers=["CPUExecutionProvider"])

    val = pd.read_parquet(D / "val.parquet")
    test = pd.read_parquet(D / "test.parquet")
    Tt = np.load(D / "teacher_test.npy")

    # PyTorch vs ONNX parity on a sample
    sample = test.text.astype(str).tolist()[:200]
    with torch.no_grad():
        pt = [ExportWrapper(model)(torch.from_numpy(ids_for(t))) for t in sample]
    p32, e32, _ = run_onnx(s32, sample)
    parity = {
        "max_abs_prob_diff_torch_vs_onnx_fp32": float(max(np.abs(pt[i][0].numpy()[0] - p32[i]).max() for i in range(len(sample)))),
        "max_abs_emb_diff_torch_vs_onnx_fp32": float(max(np.abs(pt[i][1].numpy()[0] - e32[i]).max() for i in range(len(sample)))),
    }

    # threshold for "unsure" chosen on VALIDATION (fp32)
    pv, _, _ = run_onnx(s32, val.text.astype(str).tolist())
    conf_v = pv.max(1)
    grid = []
    for t in [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9]:
        m = conf_v >= t
        grid.append({"threshold": t, "coverage": float(m.mean()), "accuracy_above": float((pv.argmax(1)[m] == val.y.values[m]).mean())})
    chosen = next((g["threshold"] for g in grid if g["accuracy_above"] >= 0.9), 0.9)

    results = {"tokenizer_version": TOKENIZER_VERSION, "checkpoint_epoch": int(ck["epoch"]), "parity": parity, "threshold": {"rule": "smallest t on val with accuracy-above-threshold >= 0.90", "val_grid": grid, "chosen": chosen}}
    texts = test.text.astype(str).tolist()
    for name, sess in (("fp32", s32), ("int8", s8)):
        p, e, times = run_onnx(sess, texts)
        pred = p.argmax(1)
        r = {"all": report(test.y.values, pred)}
        for lang in ("tr", "fa", "en"):
            m = (test.lang == lang).values
            r[lang] = report(test.y.values[m], pred[m])
            mc = m & (p.max(1) >= chosen)
            r[lang]["coverage_at_threshold"] = float(mc.sum() / max(1, m.sum()))
            r[lang]["accuracy_at_threshold"] = float((pred[mc] == test.y.values[mc]).mean()) if mc.any() else None
        r["distill_cosine_to_teacher_mean"] = float(np.mean(np.sum(e * Tt, axis=1)))
        r["latency_ms"] = {"median": float(np.median(times) * 1000), "p95": float(np.percentile(times, 95) * 1000), "runtime": "onnxruntime CPU, 1 thread, batch 1"}
        r["size_bytes"] = (fp32 if name == "fp32" else int8).stat().st_size
        results[name] = r
        if name == "fp32":
            fp32_pred, fp32_p = pred, p
        else:
            results["int8_agreement_with_fp32"] = float(np.mean(pred == fp32_pred))
            results["int8_max_abs_prob_diff"] = float(np.abs(p - fp32_p).max())

    use_int8 = results["fp32"]["all"]["macro_f1"] - results["int8"]["all"]["macro_f1"] < 0.01 and results["int8"]["distill_cosine_to_teacher_mean"] > results["fp32"]["distill_cosine_to_teacher_mean"] - 0.02
    shipped = int8 if use_int8 else fp32
    (OUT / "model.onnx").write_bytes(shipped.read_bytes())
    results["shipped"] = "int8-dynamic" if use_int8 else "fp32"
    ship_sess = s8 if use_int8 else s32

    # semantic retrieval: Persian message given its Turkish meaning (labels = existing pairs)
    db = load_messages()
    T = np.load(D / "teacher_messages.npy")
    ntr, nfa = len(db["turkish"]), len(db["farsi"])
    _, q_student, _ = run_onnx(ship_sess, [m["meaning"] for m in db["farsi"]])
    docs = T[ntr : ntr + nfa]
    ranks = []
    for i in range(nfa):
        order = np.argsort(-(docs @ q_student[i]), kind="stable")
        ranks.append(int(np.where(order == i)[0][0]) + 1)
    ranks = np.array(ranks)
    results["crosslingual_meaning_to_persian_student_query"] = {"n": int(nfa), "recall@1": float(np.mean(ranks <= 1)), "recall@5": float(np.mean(ranks <= 5)), "mrr": float(np.mean(1 / ranks))}
    # agreement of student-query top-3 with teacher-query top-3 over ALL messages, using held-out test sentences as queries
    keys_rows, vecs = [], []
    for j, m in enumerate(db["turkish"]):
        keys_rows.append(f"tr:{m['id']}")
        vecs.append(T[j])
    for j, m in enumerate(db["farsi"]):
        keys_rows += [f"fa:{m['id']}", f"fa:{m['id']}"]
        vecs += [T[ntr + j], T[ntr + nfa + j]]
    V = np.array(vecs, dtype=np.float32)

    def topk(q, k=3):
        s = V @ q
        best = {}
        for key, sc in zip(keys_rows, s):
            best[key] = max(best.get(key, -9), sc)
        return [k_ for k_, _ in sorted(best.items(), key=lambda kv: -kv[1])[:k]]

    qtexts = texts[:300]
    _, qs, _ = run_onnx(ship_sess, qtexts)
    overlap = [len(set(topk(qs[i])) & set(topk(Tt[i]))) / 3 for i in range(len(qtexts))]
    results["semantic_search_top3_overlap_student_vs_teacher"] = {"queries": len(qtexts), "mean_overlap": float(np.mean(overlap))}

    # The student's embedding is evaluated above but NOT used for free-text search in the UI:
    # its cross-lingual retrieval is near chance, so shipping it would mislead.
    REC.mkdir(parents=True, exist_ok=True)
    all_keys = [f"tr:{m['id']}" for m in db["turkish"]] + [f"fa:{m['id']}" for m in db["farsi"]]
    # precomputed "similar notes" for every message (neural, cross-lingual)
    item_vecs = {k: [] for k in all_keys}
    for k, v in zip(keys_rows, V):
        item_vecs[k].append(v)
    centroid = {k: np.mean(v, 0) / np.linalg.norm(np.mean(v, 0)) for k, v in item_vecs.items()}
    neighbors = {}
    for k in all_keys:
        sims = sorted(((float(centroid[k] @ centroid[o]), o) for o in all_keys if o != k), reverse=True)
        neighbors[k] = [o for _, o in sims[:5]]
    (REC / "neighbors.json").write_text(json.dumps({"method": "cosine over multilingual MiniLM embeddings", "neighbors": neighbors}))

    meta = {
        "labels": ["heavy", "soft"],
        "label_meaning": "binary polarity of the WRITTEN TEXT only; used to tint visuals, never to infer a person's emotions",
        "threshold": chosen,
        "embedding_dim": int(V.shape[1]),
        "embedding_note": "distilled embedding is exported for evaluation only; the UI does not use it (see MODEL_CARD.md)",
        "input": "ids",
        "outputs": {"probs": "probs", "embedding": "embedding", "attention": "attention"},
        "max_feats": MAX_FEATS,
        "buckets": BUCKETS,
        "tokenizer_version": TOKENIZER_VERSION,
        "precision": results["shipped"],
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=1))

    # parity fixtures for TS + onnxruntime-node
    cases_text = ["Seni görmek, günü güzel yapıyor!", "Bugün her şey çok kötü gitti.", "با تو هر لحظه قشنگ است", "این فیلم واقعا افتضاح بود", "What a lovely, quiet evening.", "I hate waiting in this line", "", "🌹🌹"]
    _, _, _ = run_onnx(ship_sess, cases_text)
    fx = []
    for t in cases_text:
        p, e, a = ship_sess.run(None, {"ids": ids_for(t)})
        fx.append({"text": t, "probs": p[0].tolist(), "embedding_head": e[0][:16].tolist(), "embedding_norm": float(np.linalg.norm(e[0]))})
    (FIXTURES / "tone").mkdir(parents=True, exist_ok=True)
    (FIXTURES / "tone" / "onnx_cases.json").write_text(json.dumps(fx, ensure_ascii=False, indent=1))

    (EVAL / "tone_metrics.json").write_text(json.dumps(results, indent=1))
    plots(results)
    print(json.dumps({k: results[k] for k in ("shipped", "parity", "int8_agreement_with_fp32", "crosslingual_meaning_to_persian_student_query", "semantic_search_top3_overlap_student_vs_teacher")}, indent=1))
    for n in ("fp32", "int8"):
        print(n, {l: round(results[n][l]["macro_f1"], 4) for l in ("all", "tr", "fa", "en")}, "size", results[n]["size_bytes"], "lat", round(results[n]["latency_ms"]["median"], 2))


def plots(results: dict) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    DOCS.mkdir(parents=True, exist_ok=True)
    log = json.loads((EVAL / "tone_train_log.json").read_text())["epochs"]
    ep = [e["epoch"] for e in log]
    fig, ax = plt.subplots(1, 2, figsize=(9, 3.2))
    ax[0].plot(ep, [e["train"]["tone_ce"] for e in log], "o-", label="train")
    ax[0].plot(ep, [e["val"]["tone_ce"] for e in log], "o-", label="val")
    ax[0].set_title("tone cross-entropy")
    ax[1].plot(ep, [e["train"]["distill_loss"] for e in log], "o-", label="train")
    ax[1].plot(ep, [e["val"]["distill_loss"] for e in log], "o-", label="val")
    ax[1].set_title("distillation loss (1 - cos)")
    for a in ax:
        a.set_xlabel("epoch")
        a.legend()
    fig.tight_layout()
    fig.savefig(DOCS / "tone_loss.png", dpi=120)
    fig, axes = plt.subplots(1, 3, figsize=(9, 3))
    for a, lang in zip(axes, ("tr", "fa", "en")):
        cm = np.array(results[results["shipped"].split("-")[0]][lang]["confusion_matrix"])
        a.imshow(cm, cmap="copper")
        for i in range(2):
            for j in range(2):
                a.text(j, i, cm[i, j], ha="center", va="center", color="white")
        a.set_xticks([0, 1], ["heavy", "soft"])
        a.set_yticks([0, 1], ["heavy", "soft"])
        a.set_title(f"{lang} (rows = true)")
    fig.tight_layout()
    fig.savefig(DOCS / "tone_confusion.png", dpi=120)


if __name__ == "__main__":
    main()
