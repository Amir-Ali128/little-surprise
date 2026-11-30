"""Shared paths and the multilingual hashed-subword tokenizer.

The tokenizer is deliberately simple so it can be re-implemented byte-for-byte in
TypeScript (`lib/ml/tokenizer.ts`). Parity is verified by `tests/fixtures/tone/tokenizer_cases.json`.

Spec (version 1)
----------------
1. normalize: NFKC -> Arabic->Persian letter unification (ي->ی, ى->ی, ك->ک, ة->ه)
   -> drop Arabic diacritics U+064B..U+065F, U+0670, tatweel U+0640 -> lower-case.
2. tokens: maximal runs of "word chars" (Unicode category L*, N*, M* or ZWNJ U+200C);
   additionally the single characters "!" and "?" and any category-So symbol (emoji).
   At most MAX_TOKENS tokens are kept.
3. features per token: "w:" + token, then character n-grams (n = 3..5) of "<" + token + ">"
   in order n=3 first, left to right; at most MAX_FEATS features in total per token.
4. id = (FNV-1a 32-bit over UTF-8 bytes of the feature) % BUCKETS + 1   (0 = padding).
"""
from __future__ import annotations

import os
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("ML_DATA", ROOT / "ml" / "data"))
HF = DATA / "hf"
EVAL = ROOT / "ml" / "evaluation"
DOCS = ROOT / "docs" / "ml"
PUBLIC_MODELS = ROOT / "public" / "models"
FIXTURES = ROOT / "tests" / "fixtures"
MESSAGES = ROOT / "data" / "messages.json"

BUCKETS = 32768
MAX_TOKENS = 64
MAX_FEATS = 24
TOKENIZER_VERSION = 1

_UNIFY = {"ي": "ی", "ى": "ی", "ك": "ک", "ة": "ه"}


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    out = []
    for ch in text:
        ch = _UNIFY.get(ch, ch)
        cp = ord(ch)
        if 0x064B <= cp <= 0x065F or cp == 0x0670 or cp == 0x0640:
            continue
        out.append(ch)
    return "".join(out).lower()


def _is_word_char(ch: str) -> bool:
    if ch == "‌":
        return True
    return unicodedata.category(ch)[0] in ("L", "N", "M")


def tokenize(text: str) -> list[str]:
    text = normalize(text)
    tokens: list[str] = []
    buf: list[str] = []
    for ch in text:
        if _is_word_char(ch):
            buf.append(ch)
            continue
        if buf:
            tokens.append("".join(buf))
            buf = []
        if ch in "!?" or unicodedata.category(ch) == "So":
            tokens.append(ch)
    if buf:
        tokens.append("".join(buf))
    # strip leading/trailing ZWNJ inside tokens, drop empties
    tokens = [t.strip("‌") for t in tokens]
    return [t for t in tokens if t][:MAX_TOKENS]


def features(token: str) -> list[str]:
    feats = ["w:" + token]
    padded = "<" + token + ">"
    chars = list(padded)
    for n in (3, 4, 5):
        for i in range(0, len(chars) - n + 1):
            feats.append("".join(chars[i : i + n]))
            if len(feats) >= MAX_FEATS:
                return feats
    return feats


def fnv1a(s: str) -> int:
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def encode(text: str) -> list[list[int]]:
    """Return a ragged [tokens][features] id matrix (ids in 1..BUCKETS)."""
    return [[fnv1a(f) % BUCKETS + 1 for f in features(t)] for t in tokenize(text)]


def pad_batch(encoded: list[list[list[int]]]):
    import numpy as np

    T = max(1, max((len(e) for e in encoded), default=1))
    arr = np.zeros((len(encoded), T, MAX_FEATS), dtype=np.int64)
    lengths = np.zeros((len(encoded),), dtype=np.int64)
    for i, e in enumerate(encoded):
        lengths[i] = max(1, len(e))
        for t, ids in enumerate(e):
            arr[i, t, : len(ids)] = ids
    return arr, lengths


def load_messages():
    import json

    with MESSAGES.open(encoding="utf-8") as f:
        return json.load(f)
