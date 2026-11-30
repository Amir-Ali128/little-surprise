# Agent progress

_Last updated: 2026-11-30_

## State: V3 feature-complete on `claude/midnight-angel-v3-signature-tswnre` (not merged, not deployed)

### Done
- [x] Inspected V2 (Flask + single template) and the reference project (Next.js + ONNX)
- [x] Protected content config + hash-pinned V2 fixtures + preservation tests
- [x] Next.js 15 app, middleware gate, signed sessions, rate limits, CSP, headers, privacy build check
- [x] Note service: V2 prompt verbatim, structured output, validation, dedup, caps, offline fallback
- [x] 3D scenes: entrance, gift box, envelope, particle wings, rose garden, butterflies, constellation, carbon heart, petals
- [x] Web Audio nocturne + effects; calm mode; quality tiers; static fallback
- [x] ML: tone dataset (TR/FA/EN), teacher embeddings, 4 baselines, student (2 runs), ONNX + INT8, parity
- [x] ML: TF-IDF recommender, K-Means evaluation, neural neighbours, preference recommender
- [x] Vision: 4 backbones compared, export + quantization evaluation, MobileNetV3-Small shipped
- [x] Tests: 58 unit, 33 E2E (3 viewports), 7 pytest; screenshots reviewed and visual fixes applied
- [x] Docs: README, ARCHITECTURE, MODEL_CARD, SECURITY, PRIVACY, DEPLOYMENT, FINAL_REPORT, CLAUDE.md, ml/DATASETS.md

### Open / needs the owner
- Repository visibility decision (V2 texts are in git history)
- Render switch to Node and a real-device check (Android + iOS)
- Optional: real-key test of the AI note

### Ideas not pursued (and why)
- Pruned multilingual MiniLM in the browser for free-text neural search (~40 MB download; too heavy for mobile)
- Neural style transfer (no clear purpose; duplicates shader visuals)
- RF/LR atmosphere model (would need fabricated preference data)
