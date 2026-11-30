# CLAUDE.md — project instructions

Project: **Little Surprise V3 — Midnight Angel Signature Edition**, a private, password-protected digital gift
for Tannaz (Next.js 15 + R3F, offline Python ML, in-browser ONNX inference).
Read `AGENT_PROGRESS.md` for current state, then `ARCHITECTURE.md`.

## Non-negotiables
- **Never rewrite, shorten, translate, reorder or remove the original texts** in `content/gift.config.ts`
  (`legacy`) or `data/messages.json`. `npm test` must keep `content-preservation.test.ts` green; the V2
  fixtures in `tests/fixtures/legacy/` are hash-pinned and must not be edited.
- No emotionally pressuring or possessive copy. New UI text goes in `gift.v3`, short and neutral.
- Visual identity: midnight black / obsidian, rose gold `#c9977e`/`#e7c3b1`, ivory `#f3eee8`, carbon fibre,
  black hearts, wings, halos, black roses. No neon, no template look.
- Personal content stays server-only and behind the gate; never import `content/gift.config.ts` from a
  client module. The build runs `scripts/check-bundle-privacy.mjs`.
- Never send visitor-entered text or images anywhere; ML runs in the browser. Never collect interaction history.
- Never fabricate data, metrics or "trained" claims. Report only numbers from `ml/evaluation/*.json`.
- Tone model = polarity of written text for lighting only; never present it as reading emotions.
- Do not deploy, merge, or change repository visibility without the owner.

## Commands
```bash
npm run lint && npm run typecheck && npm test       # must stay green
npm run build && npm run test:e2e                   # Playwright, --trace off
/home/user/.mlenv/bin/python -m pytest tests/python  # ML contract tests
```
ML pipeline order: `ml/tone/prepare_data.py → teacher_embed.py → baselines.py → train.py → export.py`,
`ml/recommend/build_tfidf.py`, `ml/vision/pipeline.py split|features|heads|export <backbone>|fixtures`.
If a model changes, regenerate fixtures and re-run the parity tests (`tests/unit/onnx-parity.test.ts`).

## Conventions
- TypeScript strict + `noUncheckedIndexedAccess`; ESLint `next/core-web-vitals`.
- `lib/ml/tokenizer.ts` must stay byte-identical to `ml/common.py` (spec v1).
- Respect `prefers-reduced-motion` and calm mode (`ReducedCtx`, `ease()`).
- Commit messages: descriptive, no model names.
