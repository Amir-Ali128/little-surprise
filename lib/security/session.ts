/**
 * Signed session tokens for the private gift gate (Web Crypto only, so it runs
 * in both the Edge middleware and Node route handlers).
 *
 * Token: `v2.<expiresAtSeconds>.<sid>.<sig>`, sig = base64url(HMAC-SHA256(key, "v2.<exp>.<sid>")).
 * `sid` is a random, meaningless per-visit id used only for in-memory rate limits
 * and duplicate-note prevention. It is never logged or persisted.
 *
 * Environment (kept compatible with the V2 Render setup):
 *   SITE_PASSWORD   (or legacy ACCESS_PASSWORD) — the gift password
 *   SECRET_KEY      — cookie signing secret (falls back to a value derived from the password)
 *   SESSION_HOURS   — optional session lifetime, default 12
 *   COOKIE_SECURE   — "false" only for local http development
 */
export const SESSION_COOKIE = "ls_session";
const VERSION = "v2";
const encoder = new TextEncoder();

export interface GateConfig {
  password: string | undefined;
  secret: string | undefined;
  maxAgeSeconds: number;
  isProduction: boolean;
  cookieSecure: boolean;
}

export function readGateConfig(env: Record<string, string | undefined> = process.env): GateConfig {
  const hours = Number.parseInt(env.SESSION_HOURS ?? "12", 10);
  const safeHours = Number.isFinite(hours) && hours > 0 && hours <= 24 * 30 ? hours : 12;
  const password = (env.SITE_PASSWORD ?? env.ACCESS_PASSWORD ?? "").trim() || undefined;
  return {
    password,
    secret: env.SECRET_KEY?.trim() || undefined,
    maxAgeSeconds: safeHours * 3600,
    isProduction: env.NODE_ENV === "production",
    cookieSecure: (env.COOKIE_SECURE ?? "true").toLowerCase() !== "false",
  };
}

export type GateMode = "open-dev" | "locked" | "misconfigured";

/** Production without a password fails closed; local dev without one is open. */
export function gateMode(cfg: GateConfig): GateMode {
  if (cfg.password) return "locked";
  return cfg.isProduction ? "misconfigured" : "open-dev";
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function signingKey(cfg: GateConfig): Promise<CryptoKey> {
  const raw = cfg.secret ?? (await sha256Hex(`little-surprise-session:${cfg.password ?? ""}`));
  return crypto.subtle.importKey("raw", encoder.encode(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

/** Constant-time string comparison. */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export function newSessionId(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(12)));
}

export async function createSessionToken(cfg: GateConfig, nowMs = Date.now(), sid = newSessionId()): Promise<string> {
  const expires = Math.floor(nowMs / 1000) + cfg.maxAgeSeconds;
  const payload = `${VERSION}.${expires}.${sid}`;
  const sig = await crypto.subtle.sign("HMAC", await signingKey(cfg), encoder.encode(payload));
  return `${payload}.${toBase64Url(sig)}`;
}

export interface SessionInfo {
  sid: string;
  expiresAt: number;
}

export async function readSession(
  cfg: GateConfig,
  token: string | undefined,
  nowMs = Date.now(),
): Promise<SessionInfo | null> {
  if (!token || token.length > 200) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [version, expiresStr, sid, sig] = parts as [string, string, string, string];
  if (version !== VERSION || !/^\d{1,12}$/.test(expiresStr) || !/^[A-Za-z0-9_-]{8,32}$/.test(sid)) return null;
  if (Number(expiresStr) * 1000 <= nowMs) return null;
  const expected = await crypto.subtle.sign(
    "HMAC",
    await signingKey(cfg),
    encoder.encode(`${version}.${expiresStr}.${sid}`),
  );
  if (!timingSafeEqualStr(toBase64Url(expected), sig)) return null;
  return { sid, expiresAt: Number(expiresStr) };
}

export async function verifySessionToken(cfg: GateConfig, token: string | undefined, nowMs = Date.now()) {
  return (await readSession(cfg, token, nowMs)) !== null;
}

/** Hash both sides first so comparison time does not depend on where they differ. */
export async function passwordMatches(cfg: GateConfig, submitted: string): Promise<boolean> {
  if (!cfg.password) return false;
  const [a, b] = await Promise.all([
    sha256Hex(submitted.trim().normalize("NFKC")),
    sha256Hex(cfg.password.normalize("NFKC")),
  ]);
  return timingSafeEqualStr(a, b);
}

export function cookieOptions(cfg: GateConfig) {
  return {
    httpOnly: true,
    secure: cfg.cookieSecure,
    sameSite: "strict" as const,
    path: "/",
    maxAge: cfg.maxAgeSeconds,
  };
}
