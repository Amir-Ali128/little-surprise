# Final report — Little Surprise V3, Midnight Angel Signature Edition

Branch: `claude/midnight-angel-v3-signature-tswnre`. `main` (V2 production) is untouched.
**Nothing has been merged or deployed.**

## 1. What was delivered

| Area | Result |
|---|---|
| Content preservation | Every V2 sentence (Turkish, Persian, hidden message, errors, statuses, AI system prompt) is now in `content/gift.config.ts`; `data/messages.json` is byte-identical. 10 regression tests parse the frozen, hash-pinned V2 template and backend. |
| Architecture | Flask → Next.js 15 server mode (rationale in ARCHITECTURE.md). Render-compatible (`npm ci && npm run build`, `npm start`), same env vars. |
| Visuals | Entrance, 3D carbon/black gift box with rose-gold ribbon and volumetric light, CSS-3D envelope with a splitting wax seal, particle angel wings + halo, procedural black-rose garden with rose-gold butterflies and petals, constellation sky from semantic clusters, carbon-fibre heart with rose-gold bevels behind frosted glass, metallic typography, film grain, vignette. |
| Music | Original algorithmic D-minor nocturne synthesised with Web Audio (additive piano, generated reverb) + optional effects; nothing plays until the visitor turns it on. |
| Hidden surprises | V2 carbon-heart hold (unchanged text), signature triple-tap, tap-a-star to reveal original messages. |
| ML (classical) | TF-IDF recommender (sklearn ↔ TS parity), K-Means evaluation (weak structure, used only for visual grouping), deterministic preference → atmosphere recommender (RF/LR deliberately not trained: no real data). |
| Deep learning | Multilingual tone model (TR/FA/EN), compared against TF-IDF+LR, frozen MiniLM+LR and XLM-R zero-shot; INT8 ONNX in the browser. MobileNetV3 / EfficientNet-Lite / ResNet comparison for the image classifier. |
| AI notes | V2 prompt verbatim + JSON structured output, validation, duplicate prevention per session, cooldown + session/daily caps, offline fallback, no visitor data sent. |
| Security & privacy | Middleware gate on every route and model file, signed HttpOnly/SameSite=Strict cookie, rate limits, nonce CSP, noindex, self-hosted fonts and wasm, build-time bundle privacy check. No analytics or storage. |

## 2. Measured results (held-out test sets; source: `ml/evaluation/`)

- **Tone (shipped INT8, 3.75 MB, 0.31 ms):** macro-F1 0.826 overall — TR 0.847, FA 0.898, EN 0.675.
  Baselines: TF-IDF+LR 0.856, MiniLM+LR 0.797, XLM-R zero-shot 0.810, majority 0.333.
  INT8 vs fp32: 99.98 % agreement, no F1 loss. Abstains below 0.80 confidence.
- **Cross-lingual message retrieval** (Persian message from its Turkish meaning): MiniLM recall@1 0.932 (shipped
  as precomputed neighbours); TF-IDF 0.023 (chance); distilled student 0.023 → **not shipped**.
- **K-Means** silhouette 0.10–0.16 for k = 2–10; k = 8 used for constellations only.
- **Image classifier (MobileNetV3-Small fp32, 6.1 MB, 3.6 ms):** accuracy 0.951, macro-F1 0.928. Best backbone
  MobileNetV3-Large 0.947 at 16.8 MB. Static INT8 lost 4.4 points (Large) and collapsed (Small) → not shipped.
- **Parity:** PyTorch ↔ ONNX 2.4e-7; Python ↔ Node (same wrapper as the browser) and ↔ real browser to 1e-4.

## 3. Tests executed (all green at the final commit)

| Suite | Count | Covers |
|---|---|---|
| Vitest unit | 58 | content preservation, security tokens/limiter/CSP, note validation + fallback + cooldown + dedup, tokenizer parity, TF-IDF parity, ONNX parity (tone + vision), recommender, composer |
| Playwright E2E | 33 (11 × desktop, Android Pixel 7, iPhone 14 viewport) | access control, headers, cookie flags, rate limit, every story sentence in order, hidden heart, night lab, browser ONNX parity, no horizontal overflow, axe (no serious/critical violations) |
| pytest | 7 | message DB hash, tokenizer invariants, ONNX contracts, metrics consistency, recommend artefacts |
| Build | 1 | `next build` + bundle privacy check (189 protected strings absent from public chunks), ESLint, `tsc --noEmit` |

Screenshots of every major scene, desktop and mobile: `docs/screenshots/`. Visual problems found while
reviewing them and then fixed: grey reflective garden floor, umbrella-like roses (now layered procedural petals
with rounded tips and a tapered calyx), over-bright box lid, Turkish dotted-İ in "A SMALL GİFT", wings and box
overflowing portrait screens (aspect-aware camera), button overlapping the box.

## 4. Limitations and honest notes

- English tone accuracy is modest (0.675): only 1 226 English training tweets.
- The distilled embedding did not learn cross-lingual alignment; free-text search is lexical.
- No licensed landscape/night-sky dataset was available, so those atmospheres are manual.
- The Claude path was not exercised with a real key here (none available). The offline path is fully tested.
- WebGL screenshots were rendered with SwiftShader (software). Frame-rate on real phones was not measured here;
  quality tiers and reduced-motion/calm mode are the safeguards.
- Rate limiting is per instance (in memory).
- **The V2 personal texts are in this repository's git history.** If the repository is public, the gate cannot
  protect them; visibility is the owner's call.
- Branch name: the session required `claude/midnight-angel-v3-signature-tswnre` instead of the requested
  `feature/midnight-angel-v3-signature`. It can be renamed when the PR is merged.

## 5. Before going live

1. Decide repository visibility.
2. On Render: switch the service to Node (`npm ci && npm run build` / `npm start`); keep `SITE_PASSWORD`,
   `SECRET_KEY`, `ANTHROPIC_API_KEY`, `MODEL_NAME`; `COOKIE_SECURE=true`.
3. Open once on a real Android and a real iPhone, with sound on.
4. Optionally test one AI note with the real key.
