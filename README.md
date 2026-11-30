# Little Surprise V3 — Midnight Angel Signature Edition

A private, password-protected, cinematic digital gift for Tannaz — midnight black and obsidian, rose gold,
carbon fibre, black hearts and roses, angel wings and halos — with small, honest machine-learning
features working quietly in the background.

> Bu proje Tannaz için hazırlanmış özel bir dijital hediyedir. V2'deki tüm mesajlar, Türkçe ve Farsça
> cümleler, gizli mesaj ve hikâye **birebir** korunmuştur; otomatik testler bunu her seferinde doğrular.

## The experience

| Step | What happens |
|---|---|
| Entrance | Rose-gold seal, metallic `فرشته`, starfield and drifting motes; server-side password check |
| Gift box | 3D black lacquer / carbon-fibre box with rose-gold ribbon and bow; tap → lid lifts, a volumetric light shaft rises |
| Envelope | The V2 letter, now in CSS 3D: the wax seal splits, the flap opens, the letter rises |
| Angel | Thousands of glowing particles gather into wings and a halo |
| 01 · FOR YOU | Original text over the particle wings |
| 02 · A LITTLE THOUGHT | Midnight rose garden — procedural black roses, rose-gold butterflies, falling petals |
| 03 · فارسی | Constellation sky; each constellation is a semantic cluster of the original messages |
| 04 · WHY THIS EXISTS | The gift box again, open, glowing |
| 05 · JUST FOR THIS MOMENT | AI/offline bilingual note + interactive constellation: tap a star to read an original message and its cross-lingual neighbours |
| 06 · THAT'S ALL | Carbon-fibre heart with polished rose-gold edges behind frosted glass, wings, petals |
| Hidden | Hold the carbon heart 3 s (V2 surprise, unchanged) · triple-tap the signature |

Controls: original ambient piano (synthesised live, off until turned on), optional sound effects,
calm-motion mode, and the optional **gece atölyesi** (night lab).

## AI behind the scenes (all optional, all on-device except the note)

| Feature | Model | Where it runs |
|---|---|---|
| Similar notes (cross-lingual) / constellation clusters | Multilingual MiniLM embeddings (frozen) + K-Means | precomputed offline |
| Free-text search over existing messages | TF-IDF character n-grams | browser |
| Tone-tinted lighting (TR · FA · EN) | Hashed-subword BiLSTM-attention, INT8 ONNX, 3.75 MB | browser (ONNX Runtime Web) |
| Image → atmosphere | MobileNetV3-Small + trained head (roses / other flowers / other), 6.1 MB | browser |
| Preference → atmosphere | Deterministic transparent recommender (no fabricated training data) | browser |
| "Bu an için" note | Claude, V2 prompt verbatim, structured output + validation; offline fallback | server |

Headline numbers (held-out test sets): tone macro-F1 0.826 (TR 0.847 · FA 0.898 · EN 0.675);
cross-lingual message retrieval recall@1 0.932; image classifier macro-F1 0.928. Screenshots: `docs/screenshots/`.

Measured results, limitations and intended use: **[MODEL_CARD.md](MODEL_CARD.md)**.
Full report: **[FINAL_REPORT.md](FINAL_REPORT.md)**.

## Quick start

```bash
npm ci
cp .env.example .env.local        # SITE_PASSWORD, SECRET_KEY, COOKIE_SECURE=false for http
npm run dev
```

Quality gates:

```bash
npm run lint && npm run typecheck && npm test   # unit + content preservation + ONNX parity
npm run build                                   # includes the bundle privacy check
npm run test:e2e                                # Playwright: desktop, Android, iPhone viewports
python -m pytest tests/python                   # ML contract tests (needs ml/requirements.txt)
```

## Documentation

[ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [PRIVACY.md](PRIVACY.md) ·
[DEPLOYMENT.md](DEPLOYMENT.md) · [MODEL_CARD.md](MODEL_CARD.md) · [ml/DATASETS.md](ml/DATASETS.md) ·
[FINAL_REPORT.md](FINAL_REPORT.md) · [AGENT_PROGRESS.md](AGENT_PROGRESS.md) · [CLAUDE.md](CLAUDE.md)

## Privacy in one paragraph

No analytics, tracking, fingerprinting, location, camera or microphone. Nothing typed or chosen is stored or
sent anywhere; the text and image tools run in the browser. The only external request is the optional AI
note, and it contains no visitor data.

— Amir
