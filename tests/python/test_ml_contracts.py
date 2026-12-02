"""Contract tests for the shipped ML artefacts (run: python -m pytest tests/python)."""
import hashlib
import json
from pathlib import Path

import numpy as np
import pytest

from common import BUCKETS, MAX_FEATS, MAX_TOKENS, encode, fnv1a, load_messages, pad_batch, tokenize

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "public" / "models"


def test_messages_untouched():
    digest = hashlib.sha256((ROOT / "data" / "messages.json").read_bytes()).hexdigest()
    assert digest == "572741d7649bb33ee88a2407c0d600a9e96c8970694286854ef7cc4e08bbd9cb"


def test_tokenizer_invariants():
    assert fnv1a("") == 0x811C9DC5
    assert tokenize("Merhaba, DÜNYA!") == ["merhaba", "dünya", "!"]
    assert tokenize("كتاب") == ["کتاب"]  # Arabic kaf/yeh unified to Persian
    long = encode("kelime " * 200)
    assert len(long) == MAX_TOKENS
    assert all(1 <= i <= BUCKETS and len(row) <= MAX_FEATS for row in long for i in row)
    arr, lengths = pad_batch([encode(""), encode("iki kelime")])
    assert arr.shape == (2, 2, MAX_FEATS) and lengths.tolist() == [1, 2]


def test_tokenizer_fixture_is_current():
    cases = json.loads((ROOT / "tests" / "fixtures" / "tone" / "tokenizer_cases.json").read_text())
    for c in cases:
        assert encode(c["text"]) == c["ids"]


@pytest.mark.skipif(not (MODELS / "tone" / "model.onnx").exists(), reason="tone model not exported")
def test_tone_model_contract():
    import onnxruntime as ort

    meta = json.loads((MODELS / "tone" / "meta.json").read_text())
    s = ort.InferenceSession(str(MODELS / "tone" / "model.onnx"), providers=["CPUExecutionProvider"])
    assert [i.name for i in s.get_inputs()] == [meta["input"]]
    for text in ["", "tek", "با تو هر لحظه قشنگ است", "x " * 100]:
        arr, _ = pad_batch([encode(text)])
        probs, emb, att = s.run(None, {"ids": arr})
        assert probs.shape == (1, 2) and abs(probs.sum() - 1) < 1e-5
        assert emb.shape == (1, meta["embedding_dim"]) and abs(np.linalg.norm(emb) - 1) < 1e-3
        assert att.shape[1] == arr.shape[1]
    assert 0.5 <= meta["threshold"] < 1
    assert meta["buckets"] == BUCKETS and meta["max_feats"] == MAX_FEATS


@pytest.mark.skipif(not (MODELS / "tone" / "model.onnx").exists(), reason="tone model not exported")
def test_tone_metrics_are_recorded_not_invented():
    m = json.loads((ROOT / "ml" / "evaluation" / "tone_metrics.json").read_text())
    for key in ("fp32", "int8"):
        for lang in ("all", "tr", "fa", "en"):
            r = m[key][lang]
            assert sum(map(sum, r["confusion_matrix"])) == r["n"]
            acc = (r["confusion_matrix"][0][0] + r["confusion_matrix"][1][1]) / r["n"]
            assert abs(acc - r["accuracy"]) < 1e-9


def test_recommend_artifacts_cover_every_message():
    db = load_messages()
    keys = [f"tr:{m['id']}" for m in db["turkish"]] + [f"fa:{m['id']}" for m in db["farsi"]]
    tf = json.loads((MODELS / "recommend" / "tfidf.json").read_text())
    assert tf["keys"] == keys
    clusters = json.loads((MODELS / "recommend" / "clusters.json").read_text())
    assert set(clusters["assign"]) == set(keys)
    idx = MODELS / "recommend" / "message_index.json"
    if idx.exists():
        meta = json.loads(idx.read_text())
        vec = np.frombuffer((MODELS / "recommend" / "message_index.bin").read_bytes(), dtype="<f4")
        assert vec.size == len(meta["row_keys"]) * meta["dim"]
        assert set(meta["row_keys"]) == set(keys)
        nb = json.loads((MODELS / "recommend" / "neighbors.json").read_text())["neighbors"]
        assert set(nb) == set(keys) and all(k not in v for k, v in nb.items())


@pytest.mark.skipif(not (MODELS / "vision" / "model.onnx").exists(), reason="vision model not exported")
def test_vision_model_contract():
    import onnxruntime as ort

    meta = json.loads((MODELS / "vision" / "meta.json").read_text())
    s = ort.InferenceSession(str(MODELS / "vision" / "model.onnx"), providers=["CPUExecutionProvider"])
    out = s.run(None, {meta["input"]: np.zeros((1, 3, meta["size"], meta["size"]), dtype=np.float32)})[0]
    assert out.shape == (1, len(meta["labels"]))
    assert meta["labels"] == ["roses", "other_flowers", "not_flower"]
    assert "night_sky" in meta["unsupported"]
