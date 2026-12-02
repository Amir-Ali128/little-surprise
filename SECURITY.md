# Security

Little Surprise is a private gift, not a public service. The goal is simple: **nobody without
the password can read the personal content**, and the site collects nothing about the visitor.

## Threat model (what we defend against)

| Threat | Mitigation |
|---|---|
| Someone finds the URL | Every route except the entrance, its unlock API, robots.txt, favicon and Next's static chunks requires a signed session cookie (`middleware.ts`). Without it: pages redirect to `/unlock`, everything else returns `401`. |
| Personal text leaking through public JS | Personal content lives in `content/gift.config.ts` (`import "server-only"`) and is rendered only for authenticated requests. `scripts/check-bundle-privacy.mjs` runs after every `npm run build` and **fails the build** if any protected sentence or message appears in `.next/static`. |
| Password guessing | 6 attempts / minute / client + 60 / minute globally (`app/api/unlock/route.ts`), constant-time comparison of SHA-256 digests, generic error. The client key is the right-most `X-Forwarded-For` entry (added by Render's proxy, not spoofable by the client). |
| Session forgery / theft | `v2.<exp>.<sid>.<HMAC-SHA256>` token, `HttpOnly`, `Secure` (default), `SameSite=Strict`, 12 h lifetime. Changing `SECRET_KEY` (or the password, if no key is set) revokes all sessions. |
| CSRF | `SameSite=Strict` cookie + `Sec-Fetch-Site`/`Origin` same-origin check on state-changing routes (`/api/unlock`, `/api/lock`). The only other API (`GET /api/note`) has no side effects beyond rate counters. |
| XSS | No `dangerouslySetInnerHTML`; all text is rendered by React. Strict CSP: `script-src 'self' 'nonce-…' 'wasm-unsafe-eval'` (no `unsafe-inline`/`unsafe-eval` in production), `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `connect-src 'self'`. |
| Clickjacking / embedding | `X-Frame-Options: DENY` + `frame-ancestors 'none'`. |
| Prompt injection into the AI note | The AI request contains only the fixed V2 prompt and notes the AI itself wrote earlier in the session. **No visitor-entered text is ever sent.** Output is schema-constrained (JSON), then validated (script, length, no links/markup/emoji, forbidden possessive or pressuring phrases); anything odd is discarded for an original message. |
| API key exposure / runaway cost | `ANTHROPIC_API_KEY` is read only in server code. Per-session cooldown (12 s), per-session cap (default 12 calls), process-wide daily cap (default 150), `max_tokens` 600, 20 s timeout, 1 retry. |
| Search engines | `robots.txt: Disallow: /`, `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex`, `<meta name="robots">`. |
| Third-party requests | None. Fonts (`@fontsource`), ONNX Runtime WebAssembly and all models are self-hosted; `connect-src 'self'`. |

Other headers: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy: same-origin`, and a `Permissions-Policy`
that disables camera, microphone, geolocation, payment, USB, motion sensors and interest cohorts.

## Verified by tests

- `tests/unit/security.test.ts` — token tamper/expiry/foreign-key rejection, fail-closed config, limiter, CSP.
- `tests/e2e/access.spec.ts` — 401s without a session, no story text in the entrance HTML, cookie flags,
  logout, headers, cross-site refusal, rate limiting.
- Build step — bundle privacy check.

## Known limitations

- Rate limits are in-memory and per instance (fine for one Render instance; use a shared store if scaled out).
- The password is shared knowledge; anyone who knows it can enter. Use a long, private one and share it in person.
- **Repository visibility:** the original V2 texts are already in this repository's history. If the GitHub
  repository is public, the personal content is public regardless of the gate. Making it private is the
  owner's decision and was not changed.

## Reporting

This is a personal project; report problems directly to the owner.
