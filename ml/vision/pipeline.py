"""Optional visual classifier: roses / other_flowers / not_flower.

Data (see ml/DATASETS.md):
  * TensorFlow "flower_photos" (Flickr, CC BY 2.0): roses -> roses; daisy, dandelion, sunflowers, tulips -> other_flowers
  * Imagenette2-160 (fast.ai subset of ImageNet; research/non-commercial terms) -> not_flower
Landscapes / night skies are NOT offered by the model: no properly licensed labelled dataset
was available in this environment, so those atmospheres stay manual.

Stages (python ml/vision/pipeline.py <stage>):
  split     stratified 70/15/15 split -> ml/vision/splits.json
  features  frozen ImageNet backbones (timm) -> cached pooled features (train: center + h-flip)
  heads     train a linear softmax head per backbone, compare on val/test -> ml/evaluation/vision_compare.json
  export    chosen backbone + head -> public/models/vision/model.onnx (fp32) + int8 (QDQ static) evaluation
  fixtures  224x224 RGB fixtures + expected probabilities for the TS/onnxruntime-node parity test
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, DOCS, EVAL, FIXTURES, HF, PUBLIC_MODELS, ROOT  # noqa: E402

LABELS = ["roses", "other_flowers", "not_flower"]
FLOWERS = {"roses": 0, "daisy": 1, "dandelion": 1, "sunflowers": 1, "tulips": 1}
SIZE = 224
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)
SEED = 13
SPLITS = ROOT / "ml" / "vision" / "splits.json"
CACHE = DATA / "vision"
BACKBONES = {
    "mobilenetv3_small_100": "timm__mobilenetv3_small_100.lamb_in1k",
    "mobilenetv3_large_100": "timm__mobilenetv3_large_100.ra_in1k",
    "efficientnet_lite0": "timm__efficientnet_lite0.ra_in1k",
    "resnet18": "timm__resnet18.a1_in1k",
}
NOT_FLOWER_N = 1500


def center_square(im: Image.Image) -> Image.Image:
    w, h = im.size
    s = min(w, h)
    return im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))


def preprocess(path: Path) -> np.ndarray:
    im = Image.open(path)
    im.load()
    return np.asarray(center_square(im.convert("RGB")).resize((SIZE, SIZE), Image.BILINEAR), dtype=np.uint8)


def to_tensor(batch_u8: np.ndarray) -> torch.Tensor:
    x = torch.from_numpy(batch_u8).float().div(255).permute(0, 3, 1, 2)
    return (x - torch.tensor(MEAN)[None, :, None, None]) / torch.tensor(STD)[None, :, None, None]


def stage_split() -> None:
    rng = np.random.default_rng(SEED)
    items = []
    for cls, y in FLOWERS.items():
        for p in sorted((DATA / "flower_photos" / cls).glob("*.jpg")):
            items.append((str(p.relative_to(DATA)), y))
    nf = sorted(str(p.relative_to(DATA)) for p in (DATA / "imagenette2-160").glob("*/*/*.JPEG"))
    for p in rng.choice(nf, NOT_FLOWER_N, replace=False):
        items.append((str(p), 2))
    split = {"train": [], "val": [], "test": []}
    for y in range(3):
        group = [i for i in items if i[1] == y]
        idx = rng.permutation(len(group))
        n_val = n_test = int(round(len(group) * 0.15))
        for k, j in enumerate(idx):
            name = "test" if k < n_test else "val" if k < n_test + n_val else "train"
            split[name].append(group[j])
    SPLITS.write_text(json.dumps({"seed": SEED, "labels": LABELS, **split}))
    print({k: len(v) for k, v in split.items() if k in ("train", "val", "test")})


def load_backbone(name: str):
    import timm

    path = HF / BACKBONES[name] / "model.safetensors"
    m = timm.create_model(name, pretrained=True, num_classes=0, pretrained_cfg_overlay={"file": str(path)})
    return m.eval()


@torch.no_grad()
def stage_features() -> None:
    torch.set_num_threads(4)
    sp = json.loads(SPLITS.read_text())
    CACHE.mkdir(parents=True, exist_ok=True)
    images = {}
    for split in ("train", "val", "test"):
        images[split] = np.stack([preprocess(DATA / p) for p, _ in sp[split]])
    for name in BACKBONES:
        out = CACHE / f"feat_{name}.npz"
        if out.exists():
            continue
        m = load_backbone(name)
        feats = {}
        t0 = time.time()
        for split, arr in images.items():
            views = [arr] + ([arr[:, :, ::-1].copy()] if split == "train" else [])
            fs = []
            for v in views:
                f = [m(to_tensor(v[i : i + 64])).numpy() for i in range(0, len(v), 64)]
                fs.append(np.concatenate(f))
            feats[split] = np.concatenate(fs)
            feats[f"{split}_y"] = np.tile(np.array([y for _, y in sp[split]]), len(views))
        np.savez(out, **feats)
        print(name, {k: v.shape for k, v in feats.items()}, f"{time.time() - t0:.0f}s", flush=True)


def report(y, p) -> dict:
    pr, rc, f1, sup = precision_recall_fscore_support(y, p, labels=[0, 1, 2], zero_division=0)
    return {
        "n": int(len(y)),
        "accuracy": float(accuracy_score(y, p)),
        "macro_f1": float(f1_score(y, p, average="macro")),
        "per_class": {LABELS[i]: {"precision": float(pr[i]), "recall": float(rc[i]), "f1": float(f1[i]), "support": int(sup[i])} for i in range(3)},
        "confusion_matrix": confusion_matrix(y, p, labels=[0, 1, 2]).tolist(),
    }


def train_head(Xtr, ytr, Xva, yva, epochs=60, lr=3e-3, wd=1e-3):
    torch.manual_seed(SEED)
    Xtr_t, ytr_t = torch.from_numpy(Xtr).float(), torch.from_numpy(ytr).long()
    Xva_t, yva_t = torch.from_numpy(Xva).float(), torch.from_numpy(yva).long()
    head = torch.nn.Sequential(torch.nn.Dropout(0.2), torch.nn.Linear(Xtr.shape[1], 3))
    counts = np.bincount(ytr, minlength=3)
    w = torch.tensor(len(ytr) / (3 * counts), dtype=torch.float32)
    opt = torch.optim.AdamW(head.parameters(), lr=lr, weight_decay=wd)
    lossf = torch.nn.CrossEntropyLoss(weight=w)
    log, best = [], None
    for ep in range(epochs):
        head.train()
        perm = torch.randperm(len(Xtr_t))
        tl = 0.0
        for i in range(0, len(perm), 128):
            b = perm[i : i + 128]
            loss = lossf(head(Xtr_t[b]), ytr_t[b])
            opt.zero_grad()
            loss.backward()
            opt.step()
            tl += float(loss) * len(b)
        head.eval()
        with torch.no_grad():
            lv = head(Xva_t)
            vl = float(lossf(lv, yva_t))
            vf = f1_score(yva, lv.argmax(1).numpy(), average="macro")
        log.append({"epoch": ep + 1, "train_loss": tl / len(perm), "val_loss": vl, "val_macro_f1": float(vf)})
        if best is None or vl < best[0]:
            best = (vl, ep + 1, {k: v.clone() for k, v in head.state_dict().items()})
    head.load_state_dict(best[2])
    return head, log, best[1]


def stage_heads() -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    res = {}
    DOCS.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, len(BACKBONES), figsize=(4 * len(BACKBONES), 3), sharey=True)
    for ax, name in zip(axes, BACKBONES):
        f = np.load(CACHE / f"feat_{name}.npz")
        head, log, best_ep = train_head(f["train"], f["train_y"], f["val"], f["val_y"])
        with torch.no_grad():
            pv = head(torch.from_numpy(f["val"]).float()).argmax(1).numpy()
            pt = head(torch.from_numpy(f["test"]).float()).argmax(1).numpy()
        torch.save(head.state_dict(), CACHE / f"head_{name}.pt")
        res[name] = {"feature_dim": int(f["train"].shape[1]), "best_epoch_by_val_loss": best_ep, "val": report(f["val_y"], pv), "test": report(f["test_y"], pt), "curve": log}
        ax.plot([l["train_loss"] for l in log], label="train")
        ax.plot([l["val_loss"] for l in log], label="val")
        ax.set_title(name, fontsize=9)
        ax.set_xlabel("epoch")
        print(name, "val F1", round(res[name]["val"]["macro_f1"], 4), "test F1", round(res[name]["test"]["macro_f1"], 4))
    axes[0].set_ylabel("cross-entropy")
    axes[0].legend()
    fig.tight_layout()
    fig.savefig(DOCS / "vision_loss_curves.png", dpi=120)
    EVAL.mkdir(parents=True, exist_ok=True)
    (EVAL / "vision_compare.json").write_text(json.dumps(res, indent=1))


class Full(torch.nn.Module):
    def __init__(self, backbone, head):
        super().__init__()
        self.backbone, self.head = backbone, head

    def forward(self, x):
        return self.head(self.backbone(x))


def onnx_eval(path: Path, images: np.ndarray, y: np.ndarray) -> tuple[dict, np.ndarray, float]:
    import onnxruntime as ort

    so = ort.SessionOptions()
    so.intra_op_num_threads = 1
    s = ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])
    probs, times = [], []
    for i in range(len(images)):
        x = to_tensor(images[i : i + 1]).numpy()
        t0 = time.perf_counter()
        lo = s.run(None, {"pixels": x})[0]
        times.append(time.perf_counter() - t0)
        e = np.exp(lo - lo.max(1, keepdims=True))
        probs.append(e / e.sum(1, keepdims=True))
    p = np.concatenate(probs)
    return report(y, p.argmax(1)), p, float(np.median(times[5:]) * 1000)


def stage_export(name: str) -> None:
    from onnxruntime.quantization import CalibrationDataReader, QuantFormat, QuantType, quantize_static
    from onnxruntime.quantization.shape_inference import quant_pre_process

    torch.set_num_threads(4)
    sp = json.loads(SPLITS.read_text())
    backbone = load_backbone(name)
    feat_dim = json.loads((EVAL / "vision_compare.json").read_text())[name]["feature_dim"]
    head = torch.nn.Sequential(torch.nn.Dropout(0.2), torch.nn.Linear(feat_dim, 3))
    head.load_state_dict(torch.load(CACHE / f"head_{name}.pt"))
    full = Full(backbone, head).eval()
    out = PUBLIC_MODELS / "vision"
    out.mkdir(parents=True, exist_ok=True)
    fp32 = CACHE / f"{name}_fp32.onnx"
    torch.onnx.export(full, torch.zeros(1, 3, SIZE, SIZE), str(fp32), input_names=["pixels"], output_names=["logits"], opset_version=17, dynamo=False)

    test_imgs = np.stack([preprocess(DATA / p) for p, _ in sp["test"]])
    test_y = np.array([y for _, y in sp["test"]])
    val_imgs = np.stack([preprocess(DATA / p) for p, _ in sp["val"]])
    val_y = np.array([y for _, y in sp["val"]])

    class Reader(CalibrationDataReader):
        def __init__(self):
            rng = np.random.default_rng(SEED)
            idx = rng.choice(len(sp["train"]), 200, replace=False)
            self.it = iter([{"pixels": to_tensor(preprocess(DATA / sp["train"][i][0])[None]).numpy()} for i in idx])

        def get_next(self):
            return next(self.it, None)

    pre = CACHE / f"{name}_pre.onnx"
    quant_pre_process(str(fp32), str(pre))
    int8 = CACHE / f"{name}_int8.onnx"
    quantize_static(str(pre), str(int8), Reader(), quant_format=QuantFormat.QDQ, per_channel=True, activation_type=QuantType.QUInt8, weight_type=QuantType.QInt8)

    r32, p32, ms32 = onnx_eval(fp32, test_imgs, test_y)
    r8, p8, ms8 = onnx_eval(int8, test_imgs, test_y)
    v32, pv32, _ = onnx_eval(fp32, val_imgs, val_y)
    agree = float(np.mean(p32.argmax(1) == p8.argmax(1)))

    # confidence threshold from VALIDATION: smallest t whose accuracy-above-threshold >= 0.97
    grid = [round(0.4 + 0.05 * i, 2) for i in range(12)]
    rows = []
    for t in grid:
        m = pv32.max(1) >= t
        rows.append({"threshold": t, "coverage": float(m.mean()), "accuracy_above": float((pv32.argmax(1)[m] == val_y[m]).mean()) if m.any() else None})
    chosen = next((r["threshold"] for r in rows if r["accuracy_above"] is not None and r["accuracy_above"] >= 0.97), 0.9)
    mt = p32.max(1) >= chosen
    size32 = fp32.stat().st_size
    size8 = int8.stat().st_size
    # ship int8 only if it loses < 1 point of test macro-F1
    use_int8 = (r32["macro_f1"] - r8["macro_f1"]) < 0.01
    shipped = int8 if use_int8 else fp32
    (out / "model.onnx").write_bytes(shipped.read_bytes())
    meta = {
        "backbone": name,
        "labels": LABELS,
        "size": SIZE,
        "mean": list(MEAN),
        "std": list(STD),
        "threshold": chosen,
        "input": "pixels",
        "output": "logits",
        "input_type": "float32",
        "precision": "int8-qdq" if use_int8 else "fp32",
        "unsupported": ["landscapes", "night_sky"],
    }
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    metrics = {
        "backbone": name,
        "test_fp32": r32,
        "test_int8": r8,
        "val_fp32": v32,
        "int8_top1_agreement_with_fp32": agree,
        "latency_ms_median_cpu_1thread": {"fp32": ms32, "int8": ms8},
        "size_bytes": {"fp32": size32, "int8": size8},
        "shipped": meta["precision"],
        "threshold": {"rule": "smallest t on val with accuracy-above-threshold >= 0.97", "val_grid": rows, "chosen": chosen,
                       "test_coverage": float(mt.mean()), "test_accuracy_above": float((p32.argmax(1)[mt] == test_y[mt]).mean())},
    }
    (EVAL / "vision_metrics.json").write_text(json.dumps(metrics, indent=1))
    print(json.dumps({k: v for k, v in metrics.items() if k not in ("test_fp32", "test_int8", "val_fp32", "threshold")}, indent=1))
    print("fp32 F1", r32["macro_f1"], "int8 F1", r8["macro_f1"])


def stage_fixtures() -> None:
    import onnxruntime as ort

    sp = json.loads(SPLITS.read_text())
    out = FIXTURES / "vision"
    out.mkdir(parents=True, exist_ok=True)
    s = ort.InferenceSession(str(PUBLIC_MODELS / "vision" / "model.onnx"), providers=["CPUExecutionProvider"])
    cases = []
    picks = [sp["test"][i] for i in (0, 1, len(sp["test"]) // 2, len(sp["test"]) - 2, len(sp["test"]) - 1)]
    for k, (p, y) in enumerate(picks):
        img = preprocess(DATA / p)
        (out / f"case{k}.rgb").write_bytes(img.tobytes())
        lo = s.run(None, {"pixels": to_tensor(img[None]).numpy()})[0][0]
        e = np.exp(lo - lo.max())
        cases.append({"file": f"case{k}.rgb", "label": LABELS[y], "probs": (e / e.sum()).tolist()})
    (out / "expected.json").write_text(json.dumps(cases, indent=1))
    print(len(cases), "fixtures")


if __name__ == "__main__":
    stage = sys.argv[1]
    {"split": stage_split, "features": stage_features, "heads": stage_heads, "fixtures": stage_fixtures}.get(stage, lambda: stage_export(sys.argv[2]))()
