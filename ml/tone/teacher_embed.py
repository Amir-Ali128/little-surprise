"""Compute frozen multilingual MiniLM sentence embeddings (the teacher).

Model: sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (Apache-2.0), mean pooling, L2-normalised.
Writes ml/data/tone/teacher_{distill,train,val,test,messages}.npy
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, HF, load_messages  # noqa: E402

TEACHER = HF / "sentence-transformers__paraphrase-multilingual-MiniLM-L12-v2"


def load_teacher():
    from transformers import AutoModel, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(TEACHER)
    model = AutoModel.from_pretrained(TEACHER).eval()
    return tok, model


@torch.no_grad()
def embed(texts: list[str], tok, model, bs: int = 64) -> np.ndarray:
    out = []
    order = np.argsort([len(t) for t in texts])
    for i in range(0, len(texts), bs):
        idx = order[i : i + bs]
        batch = tok([texts[j] for j in idx], padding=True, truncation=True, max_length=128, return_tensors="pt")
        h = model(**batch).last_hidden_state
        m = batch["attention_mask"].unsqueeze(-1).float()
        e = (h * m).sum(1) / m.sum(1).clamp(min=1e-9)
        e = torch.nn.functional.normalize(e, dim=-1)
        out.append((idx, e.numpy()))
    res = np.zeros((len(texts), out[0][1].shape[1]), dtype=np.float32)
    for idx, e in out:
        res[idx] = e
    return res


def message_texts() -> list[str]:
    db = load_messages()
    return [m["text"] for m in db["turkish"]] + [m["text"] for m in db["farsi"]] + [m["meaning"] for m in db["farsi"]]


def main() -> None:
    torch.set_num_threads(4)
    tok, model = load_teacher()
    d = DATA / "tone"
    jobs = {"messages": message_texts()}
    for n in ("val", "test", "train", "distill"):
        jobs[n] = pd.read_parquet(d / f"{n}.parquet").text.astype(str).tolist()
    for name, texts in jobs.items():
        t0 = time.time()
        e = embed(texts, tok, model)
        np.save(d / f"teacher_{name}.npy", e)
        print(f"{name}: {len(texts)} in {time.time() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
