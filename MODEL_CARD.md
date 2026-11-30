# Model card — Little Surprise V3

Every number below comes from `ml/evaluation/*.json`, which the scripts in `ml/` write. All results are
on **held-out test splits** that were not used for training or model selection. Hardware: 4-core CPU, no GPU.

Intended use: **small visual personalisation inside a private gift.** None of these models infers a
person's emotions, personality or feelings, and the interface never says that it does.

---

## 1. Tone / multilingual text model (shipped)

**What it does:** estimates the binary polarity (*heavy* = negative-leaning, *soft* = positive-leaning) of a
sentence someone chooses to type in the night lab, in Turkish, Persian or English. The only effect is a
suggested lighting atmosphere, and a manual choice always overrides it. Below the confidence threshold it
says *belirsiz* (unsure) and changes nothing.

**Architecture:** hashed sub-word features (word + character 3–5-grams, FNV-1a → 32 768 buckets, 96-d)
→ BiLSTM (2×128) → additive attention → (a) 2-way tone head, (b) 384-d projection distilled from frozen
multilingual MiniLM (multi-task). 3.7 M parameters. The tokenizer is re-implemented byte-for-byte in TypeScript.

**Data:** 34 067 train / 2 569 val / 4 034 test rows from SemEval-2017 EN, winvoker TR and ParsiNLU FA
(licences in `ml/DATASETS.md`). Neutral classes are excluded on purpose: Turkish "neutral" is 100 % Wikipedia,
and Persian has only 41 neutral rows. 39 773 unlabelled sentences are used for distillation.

**Training:** AdamW, OneCycle, dropout 0.4, weight decay 0.01, √-balanced language weights, early stopping
on validation (best epoch 3 of 6). Run 1 used full language balancing and overfitted the small EN/FA sets
(val macro-F1 fell from 0.806 to 0.648); that log is kept in the history, not hidden.

### Architecture comparison — test macro-F1 (accuracy)

| Model | All | TR | FA | EN | Ships to browser? |
|---|---|---|---|---|---|
| Majority class | 0.333 | 0.333 | 0.326 | 0.333 | – |
| TF-IDF (word 1–2 + char 2–5) + LogReg | **0.856** | **0.867** | 0.890 | 0.774 | no: ~500 k features |
| Multilingual MiniLM (frozen) + LogReg | 0.797 | 0.778 | 0.886 | 0.862 | no: 118 M params |
| XLM-RoBERTa sentiment, zero-shot | 0.810 | 0.786 | 0.878 | **0.915** | no: 278 M params, 48 min CPU for the test set, licence unclear |
| **Student BiLSTM-attention (INT8, shipped)** | 0.826 | 0.847 | **0.898** | 0.675 | **yes: 3.75 MB, 0.31 ms** |

Per class (shipped, all languages): heavy P 0.798 / R 0.873 / F1 0.834; soft P 0.861 / R 0.780 / F1 0.818.
Confusion matrix `[[1758, 255], [445, 1576]]` (rows = true heavy, soft). Plots: `docs/ml/tone_confusion.png`,
`docs/ml/tone_loss.png`.

**Abstention threshold** (chosen on validation: smallest t with accuracy ≥ 0.90 above t) = **0.80**.
On test: TR 74 % covered at 92.4 % accuracy, FA 86 % at 92.7 %, EN 64 % at 75.8 %.

**Quantization:** dynamic INT8 (MatMul/Gather/LSTM/Gemm). Size 14.9 MB → 3.75 MB. 99.98 % top-1 agreement
with fp32, macro-F1 unchanged (0.826). Median latency 0.40 → 0.31 ms (onnxruntime CPU, 1 thread).

**Parity:** PyTorch vs ONNX max |Δp| = 2.4e-7. Python ONNX vs JavaScript (onnxruntime-node, same wrapper as the
browser) and vs the real browser (Playwright, onnxruntime-web) agree to 4 decimals on fixture sentences.

**Limitations:** English is weak (0.675): the English training set is just 1 226 tweets. Product/movie-review
domains dominate TR and FA, so poetic sentences are out-of-domain. Sarcasm and mixed tone are not modelled.

### Distilled embedding — evaluated, NOT used

The 384-d head was meant to provide free-text neural search over the original messages. Measured:
mean cosine to the teacher 0.575. Retrieving a Persian message from its Turkish meaning: recall@1 **0.023**
(chance 0.023), recall@5 0.18. Top-3 overlap with the teacher's results on 300 test queries: 0.28.
Without parallel data, a from-scratch subword student did not learn cross-lingual alignment. **The UI
therefore does not use it.** Free-text search stays lexical (TF-IDF), and neural similarity uses the
teacher's precomputed vectors (section 2).

---

## 2. Message recommendation & semantic clustering (shipped as precomputed data)

- **TF-IDF + cosine** (character 2–4-grams, sublinear tf, l2), 99 items (55 TR, 44 FA), 2 691-gram vocabulary.
  It runs in the browser for free-text queries. scikit-learn ↔ TypeScript parity is tested on 8 queries.
- **Neural neighbours:** frozen `paraphrase-multilingual-MiniLM-L12-v2` embeddings computed offline. Retrieving
  each Persian message from its Turkish meaning: recall@1 **0.932**, recall@5 1.0, MRR 0.962. TF-IDF scores
  0.023 (chance) on the same task, because it cannot cross scripts. These power "similar notes" when a star is tapped.
- **K-Means** (cosine silhouette, k = 2…10): 0.163, 0.103, 0.112, 0.135, 0.143, 0.127, 0.145, 0.157, 0.150.
  The structure is weak, as expected for 99 short, similar sentences. k is chosen in 4–8 (fixed in advance so the
  sky has readable constellations) → **k = 8**. The clusters are cross-lingual, not split by language
  (`language_mix_per_cluster` in the JSON). They are used only to group stars visually, never to change text.

## 3. Atmosphere recommendation (deterministic baseline, shipped)

The visitor explicitly chooses light / feel / motif, and a transparent scoring table returns one of 5
atmospheres. Random Forest and Logistic Regression were **considered but not trained**: no real labelled
(preference → preferred atmosphere) data exists, and creating some would mean fabricating user behaviour.
Priority: manual > preferences > AI suggestion > scene default. Unit-tested.

---

## 4. Vision classifier (shipped)

**Task:** roses / other flowers / not a flower, for an optional image the visitor picks. The image stays on
the device and only suggests an atmosphere. Landscapes and night skies are **not** predicted: no clearly
licensed dataset was available.

**Data:** TF `flower_photos` (CC BY 2.0) + 1 500 Imagenette images; stratified 70/15/15 split (seed 13):
3 620 train (×2 with horizontal flip) / 775 val / 775 test.

**Method:** frozen ImageNet backbones (timm) + trained linear softmax head (class-weighted CE, AdamW,
best epoch by validation loss). Loss curves: `docs/ml/vision_loss_curves.png`.

| Backbone | Feature dim | Val macro-F1 | Test macro-F1 |
|---|---|---|---|
| MobileNetV3-Small | 1024 | 0.945 | 0.928 |
| MobileNetV3-Large | 1280 | **0.966** | **0.947** |
| EfficientNet-Lite0 | 1280 | 0.957 | 0.928 |
| ResNet-18 | 512 | 0.943 | 0.922 |

**Export & quantization** (ONNX, onnxruntime CPU, 1 thread):

| | fp32 size | fp32 test F1 | fp32 latency | INT8 (static QDQ) size | INT8 test F1 |
|---|---|---|---|---|---|
| MobileNetV3-Large | 16.8 MB | 0.947 | 11.9 ms | 4.7 MB | 0.903 |
| **MobileNetV3-Small (shipped)** | **6.1 MB** | **0.928** | **3.6 ms** | 1.9 MB | 0.347 (collapsed) |

Selection rule (`ml/evaluation/vision_selection.json`): ship the smallest model whose validation F1 is within
0.025 of the best backbone, and quantize only if it costs < 0.01 test F1. INT8 failed that bar for both
MobileNetV3 variants (hard-swish activations are known to quantize poorly), so **fp32 MobileNetV3-Small** ships.

Shipped test results: accuracy 0.951, macro-F1 0.928; roses P 0.761 / R 0.927, other flowers P 0.984 / R 0.936,
not-flower P 0.987 / R 0.991. Confusion matrix `[[89,5,2],[28,425,1],[0,2,223]]`. With the "unsure" threshold
(0.65, chosen on validation), test coverage is 97.5 % at 96.0 % accuracy. The main error: other flowers
(especially tulips) are called roses.

---

## 5. Neural style transfer — evaluated, not built

Lightweight fast style transfer (~1.5–7 MB feed-forward networks) was considered for decorative artwork.
It was not built: it would need visitor images as input, it duplicates what the shader-based visuals already
do, and it adds a second large image model without a clear benefit. That goes against the "no redundant
models" requirement.

## 6. AI-written notes (server, optional)

Claude (model from `MODEL_NAME`, default `claude-sonnet-4-6`), with the V2 system prompt kept verbatim plus a
JSON structured-output schema. Output is validated (script, length, no links/markup/emoji, no possessive or
pressuring phrases). The model is told about earlier notes in the session so it avoids repeats. Cost is capped.
Without a key, or on any failure, an original message is used. No visitor data is sent. Not evaluated with an
API key in this environment: no key was available here, so only the offline path was exercised end-to-end.
