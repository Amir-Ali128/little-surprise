"""Build the binary tone dataset (TR / FA / EN) from properly licensed public corpora.

Sources (see ml/DATASETS.md for licences):
  EN  tyqiangz/multilingual-sentiments (english; SemEval-2017 tweets)      Apache-2.0
  TR  winvoker/turkish-sentiment-analysis-dataset                           CC BY-SA 4.0
  FA  persiannlp/parsinlu_sentiment (aspect "کلی" = overall rows only)     CC BY-NC-SA 4.0

Labels: 0 = "heavy" (negative polarity), 1 = "soft" (positive polarity).
Neutral classes are deliberately NOT used for supervision:
  * TR "Notr" is 100% Wikipedia / random sentences -> it would teach "encyclopedic style", not tone.
  * FA has only 41 neutral (0) training rows.
They are still used, unlabeled, as distillation text for the semantic encoder.

Output: ml/data/tone/{train,val,test}.parquet and distill.parquet (text only), plus
ml/evaluation/tone_dataset.json with exact counts.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, EVAL  # noqa: E402

SEED = 13
OUT = DATA / "tone"
TR_CAP_PER_SOURCE_CLASS = 4000  # keeps Turkish from swamping EN/FA, balances product reviews
TR_VAL_FRACTION = 0.05


def en_split(split: str) -> pd.DataFrame:
    df = pd.read_parquet(DATA / f"en_{split}.parquet")
    df = df[df.label != 1].copy()  # 0 positive, 1 neutral, 2 negative in this dataset
    df["y"] = (df.label == 0).astype(int)
    df["lang"] = "en"
    df["source"] = "semeval2017"
    return df[["text", "y", "lang", "source"]]


def fa_split(names: list[str]) -> pd.DataFrame:
    parts = []
    for n in names:
        d = pd.read_parquet(DATA / f"fa_{n}.parquet")
        d = d[d.aspect == "کلی"]
        d = d[d.label.isin(["-2", "-1", "1", "2"])].copy()
        d["y"] = d.label.isin(["1", "2"]).astype(int)
        parts.append(d)
    df = pd.concat(parts)
    df = df.drop_duplicates("review")
    df["text"] = df.review
    df["lang"] = "fa"
    df["source"] = np.where(df.guid.str.startswith("movie"), "parsinlu_movies", "parsinlu_food")
    return df[["text", "y", "lang", "source"]]


def tr_frame(name: str) -> pd.DataFrame:
    d = pd.read_parquet(DATA / f"tr_{name}.parquet")
    d = d[d.label != "Notr"].copy()
    d["y"] = (d.label == "Positive").astype(int)
    d["lang"] = "tr"
    d["source"] = d.dataset
    d = d[d.text.astype(str).str.strip().str.len() > 0]
    return d[["text", "y", "lang", "source"]]


def cap(df: pd.DataFrame, n: int, rng: int) -> pd.DataFrame:
    parts = [g.sample(min(len(g), n), random_state=rng) for _, g in df.groupby(["source", "y"])]
    return pd.concat(parts).reset_index(drop=True)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    tr_all = tr_frame("train").drop_duplicates("text")
    tr_test = tr_frame("test").drop_duplicates("text")
    tr_test = tr_test[~tr_test.text.isin(set(tr_all.text))]
    rng = np.random.default_rng(SEED)
    is_val = rng.random(len(tr_all)) < TR_VAL_FRACTION
    tr_val, tr_train = tr_all[is_val], tr_all[~is_val]
    tr_train = cap(tr_train, TR_CAP_PER_SOURCE_CLASS, SEED)
    tr_val = cap(tr_val, 300, SEED)
    tr_test = cap(tr_test, 400, SEED)

    train = pd.concat([en_split("train"), fa_split(["train"]), tr_train])
    val = pd.concat([en_split("validation"), fa_split(["validation_food", "validation_movies"]), tr_val])
    test = pd.concat([en_split("test"), fa_split(["test_food", "test_movies"]), tr_test])

    # leakage guard: exact-text overlap between splits is removed from val/test
    seen = set(train.text)
    val = val[~val.text.isin(seen)]
    test = test[~test.text.isin(seen | set(val.text))]

    for name, df in (("train", train), ("val", val), ("test", test)):
        df = df.sample(frac=1.0, random_state=SEED).reset_index(drop=True)
        df.to_parquet(OUT / f"{name}.parquet")

    # unlabeled distillation text: labeled train text + neutral sentences (incl. TR wiki, EN neutral tweets)
    tr_neu = pd.read_parquet(DATA / "tr_train.parquet")
    tr_neu = tr_neu[tr_neu.label == "Notr"].sample(6000, random_state=SEED).text
    en_neu = pd.read_parquet(DATA / "en_train.parquet")
    en_neu = en_neu[en_neu.label == 1].text
    fa_more = pd.read_parquet(DATA / "fa_train.parquet").review.drop_duplicates()
    distill = pd.concat([train.text, tr_neu, en_neu, fa_more]).drop_duplicates()
    distill = distill[distill.str.len().between(3, 600)]
    distill.to_frame("text").reset_index(drop=True).to_parquet(OUT / "distill.parquet")

    stats = {
        "labels": {"0": "heavy (negative polarity)", "1": "soft (positive polarity)"},
        "seed": SEED,
        "splits": {
            n: {
                "n": int(len(d)),
                "by_lang": {k: {str(y): int(c) for y, c in g.y.value_counts().sort_index().items()} for k, g in d.groupby("lang")},
            }
            for n, d in (("train", train), ("val", val), ("test", test))
        },
        "distill_sentences": int(len(distill)),
    }
    EVAL.mkdir(parents=True, exist_ok=True)
    (EVAL / "tone_dataset.json").write_text(json.dumps(stats, indent=1, ensure_ascii=False))
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main()
