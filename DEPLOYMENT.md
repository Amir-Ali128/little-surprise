# Deployment (Render)

**Nothing has been deployed from this branch.** Publishing is the owner's decision.

The app is a Node.js server (Next.js 15). It needs a server — static hosting would bypass the password gate.

## Render web service

| Setting | Value |
|---|---|
| Runtime | Node 22 (`NODE_VERSION=22`) |
| Build command | `npm ci && npm run build` |
| Start command | `npm start` (binds `$PORT`) |
| Health check | `/unlock` |

A `render.yaml` blueprint with these values is included (`autoDeploy: false`).

### Environment variables

| Name | Required | Notes |
|---|---|---|
| `SITE_PASSWORD` | yes | The gift password (legacy `ACCESS_PASSWORD` still accepted). Without it production fails closed (`503` on unlock, everything else `401`). |
| `SECRET_KEY` | recommended | Long random value: `openssl rand -hex 32`. Rotating it logs everyone out. |
| `ANTHROPIC_API_KEY` | optional | Enables AI-written notes; otherwise original messages are used. |
| `MODEL_NAME` | optional | Defaults to `claude-sonnet-4-6` (V2 setting). |
| `NOTE_SESSION_API_CAP` / `NOTE_DAILY_API_CAP` | optional | Cost caps (defaults 12 / 150). |
| `SESSION_HOURS` | optional | Default 12. |
| `COOKIE_SECURE` | optional | Keep `true` on Render. `false` only for local http. |

Existing V2 variables (`SITE_PASSWORD`, `SECRET_KEY`, `ANTHROPIC_API_KEY`, `MODEL_NAME`, `COOKIE_SECURE`)
keep working unchanged; only the build/start commands change from Python to Node.

### Resource notes

- Server memory: Next.js server only (~150–250 MB). All ML runs in the visitor's browser.
- Models are lazy-loaded only when the night lab is used (tone/semantic model and vision model sizes are in
  `MODEL_CARD.md`), and are cached privately by the browser for 24 h.

## Local run

```bash
npm ci
cp .env.example .env.local   # set SITE_PASSWORD, SECRET_KEY, COOKIE_SECURE=false
npm run dev                  # without SITE_PASSWORD in dev the gate is open (never in production)
```

## Checklist before sharing the link

- [ ] Repository visibility decided by the owner (see SECURITY.md)
- [ ] `SITE_PASSWORD` and `SECRET_KEY` set; HTTPS on
- [ ] `curl -I https://<url>/models/tone/meta.json` → `401` without a cookie
- [ ] Opened once on Android and iOS
- [ ] QR code: `python scripts/generate_qr.py https://<url>` (needs `pip install qrcode[pil]`)
