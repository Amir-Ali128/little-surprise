"""Tone baselines and architecture comparison (all on the same held-out test split).

  1. majority class
  2. TF-IDF (word 1-2 + char 2-5) + LogisticRegression        (classical)
  3. Multilingual MiniLM frozen embeddings + LogisticRegression (transfer learning)
  4. XLM-RoBERTa (cardiffnlp/twitter-xlm-roberta-base-sentiment), zero-shot on the binary task
     (positive vs negative logit; trained on tweets in 8 languages — Turkish/Persian are not among them)

Writes ml/evaluation/tone_baselines.json. Numbers are produced, never typed in.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.sparse import hstack
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, EVAL, HF  # noqa: E402

D = DATA / "tone"


def report(y, p) -> dict:
    pr, rc, f1, sup = precision_recall_fscore_support(y, p, labels=[0, 1], zero_division=0)
    return {
        "n": int(len(y)),
        "accuracy": float(accuracy_score(y, p)),
        "macro_f1": float(f1_score(y, p, average="macro", zero_division=0)),
        "per_class": {
            name: {"precision": float(pr[i]), "recall": float(rc[i]), "f1": float(f1[i]), "support": int(sup[i])}
            for i, name in enumerate(["heavy", "soft"])
        },
        "confusion_matrix": confusion_matrix(y, p, labels=[0, 1]).tolist(),
    }


def by_lang(df: pd.DataFrame, pred: np.ndarray) -> dict:
    out = {"all": report(df.y.values, pred)}
    for lang in ("tr", "fa", "en"):
        m = (df.lang == lang).values
        out[lang] = report(df.y.values[m], pred[m])
    return out


def sample_weights(df: pd.DataFrame) -> np.ndarray:
    # equalise the three languages' total weight (Turkish has ~19x more rows)
    counts = df.lang.value_counts()
    return df.lang.map(lambda l: len(df) / (3 * counts[l])).values


def main() -> None:
    train, val, test = (pd.read_parquet(D / f"{n}.parquet") for n in ("train", "val", "test"))
    results: dict = {}

    maj = int(train.y.mode()[0])
    results["majority"] = by_lang(test, np.full(len(test), maj))

    t0 = time.time()
    wv = TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_features=200_000, sublinear_tf=True)
    cv = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=3, max_features=300_000, sublinear_tf=True)
    Xtr = hstack([wv.fit_transform(train.text), cv.fit_transform(train.text)]).tocsr()
    Xva = hstack([wv.transform(val.text), cv.transform(val.text)]).tocsr()
    Xte = hstack([wv.transform(test.text), cv.transform(test.text)]).tocsr()
    best = None
    for C in (0.5, 1.0, 2.0, 4.0, 8.0):
        lr = LogisticRegression(C=C, max_iter=3000)
        lr.fit(Xtr, train.y, sample_weight=sample_weights(train))
        f = f1_score(val.y, lr.predict(Xva), average="macro")
        if best is None or f > best[0]:
            best = (f, C, lr)
    results["tfidf_logreg"] = {"C": best[1], "val_macro_f1": float(best[0]), "test": by_lang(test, best[2].predict(Xte)), "train_seconds": time.time() - t0}

    Etr, Eva, Ete = (np.load(D / f"teacher_{n}.npy") for n in ("train", "val", "test"))
    best = None
    for C in (0.25, 1.0, 4.0, 16.0):
        lr = LogisticRegression(C=C, max_iter=3000)
        lr.fit(Etr, train.y, sample_weight=sample_weights(train))
        f = f1_score(val.y, lr.predict(Eva), average="macro")
        if best is None or f > best[0]:
            best = (f, C, lr)
    results["minilm_frozen_logreg"] = {"C": best[1], "val_macro_f1": float(best[0]), "test": by_lang(test, best[2].predict(Ete))}

    try:
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        path = HF / "cardiffnlp__twitter-xlm-roberta-base-sentiment"
        tok = AutoTokenizer.from_pretrained(path)
        model = AutoModelForSequenceClassification.from_pretrained(path).eval()
        torch.set_num_threads(4)
        preds = []
        t0 = time.time()
        with torch.no_grad():
            texts = test.text.astype(str).tolist()
            for i in range(0, len(texts), 32):
                b = tok(texts[i : i + 32], padding=True, truncation=True, max_length=128, return_tensors="pt")
                logits = model(**b).logits  # 0 negative, 1 neutral, 2 positive
                preds.append((logits[:, 2] > logits[:, 0]).long().numpy())
        results["xlmr_zero_shot"] = {
            "model": "cardiffnlp/twitter-xlm-roberta-base-sentiment",
            "note": "evaluation only; not shipped (278M params, ~1.1 GB fp32, no explicit licence tag on the model card)",
            "test": by_lang(test, np.concatenate(preds)),
            "cpu_seconds_for_test": time.time() - t0,
        }
    except Exception as e:  # pragma: no cover - documented if the teacher cannot be loaded
        results["xlmr_zero_shot"] = {"error": repr(e)}

    EVAL.mkdir(parents=True, exist_ok=True)
    (EVAL / "tone_baselines.json").write_text(json.dumps(results, indent=1))
    for k, v in results.items():
        t = v.get("test", v) if isinstance(v, dict) else v
        if "all" in t:
            print(k, {l: round(t[l]["macro_f1"], 4) for l in ("all", "tr", "fa", "en")})


if __name__ == "__main__":
    main()
