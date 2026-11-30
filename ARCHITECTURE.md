# Architecture

## Decision: Flask → Next.js (server mode)

| | V2 Flask + one HTML file | V3 Next.js 15 (App Router, Node server) |
|---|---|---|
| Personal content | inlined in public `index.html` (visible before the password) | server-only module rendered after authentication; build fails if it leaks into public chunks |
| Auth | Flask session flag; page itself public | signed cookie checked in middleware for every route, API and model file |
| 3D / shaders | not practical | React Three Fiber + Three.js + GLSL, code-split and lazy |
| Types / tests | none | TypeScript strict, Vitest, Playwright |
| ML in the browser | — | ONNX Runtime Web (wasm), self-hosted |
| Render | Python web service | Node web service (same env vars) |

Python stays where it is strongest — **offline** training/evaluation in `ml/`. The server runs no Python,
so the Render instance stays small and the visitor's text never reaches it.

GSAP was evaluated and not added: Framer Motion (DOM) + `useFrame` easing (3D) already cover every
transition, and a second animation runtime would only add weight.

```
Browser ──► middleware.ts  (session check, CSP nonce, cache headers)
              │
              ├─ /unlock ─────────► Entrance (public strings only) ─► POST /api/unlock
              │
              └─ / (protected) ──► app/page.tsx (server) reads content/gift.config.ts (server-only)
                                     │
                                     ▼
                     Experience (client)
                     ├─ MidnightCanvas (R3F, lazy)  ── Starfield · ParticleWings · GiftBox · RoseGarden
                     │                                 Butterflies · Constellation · CarbonHeart · Petals
                     ├─ Envelope (Framer Motion CSS-3D) → angel reveal → StoryScenes (original text)
                     ├─ GET /api/note ── lib/notes/service.ts ── Claude (structured output) | offline fallback
                     ├─ CarbonHeartEgg (V2 hidden surprise) · TopBar (music, effects, calm mode)
                     └─ LabDrawer (lazy) ── lib/ml/* ── onnxruntime-web
                                              ├─ /models/tone/model.onnx   student encoder (tone + embedding)
                                              ├─ /models/recommend/*       TF-IDF, MiniLM message vectors, neighbours, clusters
                                              └─ /models/vision/model.onnx CNN classifier
```

## Directory map

| Path | Purpose |
|---|---|
| `content/gift.config.ts` | All personal text (verbatim V2) + short V3 UI labels. `server-only`. |
| `data/messages.json` | Original message database (byte-identical to V2, hash-tested). |
| `lib/content/` | Types, public entrance strings, message lookup. |
| `lib/security/` | Session tokens, CSP, headers, origin check, limiter, client key. |
| `lib/notes/` | Prompt (V2 verbatim), note service, output validation. |
| `lib/ml/` | Tokenizer (TS twin of Python), TF-IDF, semantic search, tone + vision wrappers, ORT loader. |
| `lib/audio/` | Deterministic composer + Web Audio engine. |
| `lib/personalization/` | Preference-based atmosphere recommender + priority resolver. |
| `components/three/` | All WebGL scenes and materials. |
| `components/experience/`, `components/lab/` | DOM experience, story, envelope, hidden heart, night lab. |
| `ml/` | Python pipelines (tone, recommend, vision), evaluation JSON. |
| `tests/` | `unit/` (Vitest), `e2e/` (Playwright), `python/` (pytest), `fixtures/` (frozen V2 + parity data). |

## Key decisions

1. **Content preservation is enforced by tests**, not by convention (`tests/unit/content-preservation.test.ts`).
2. **One small multilingual model does two jobs**: a hashed-subword BiLSTM-attention encoder distilled from
   multilingual MiniLM gives both a tone estimate and a 384-d embedding in the teacher's space, so neural
   search over the existing messages works in-browser at a fraction of the teacher's size.
3. **AI is optional and lowest priority**: manual atmosphere > explicit preferences > AI suggestion > scene default.
   If a model fails to load, the lab says so and everything else keeps working.
4. **Performance**: three quality tiers (particles, roses, DPR), lazy 3D chunk, demand rendering in reduced
   motion, static CSS sky without WebGL, audio suspended when the tab is hidden.
5. **Original music only**: an algorithmic nocturne synthesised live — no recordings, no copyright questions.
