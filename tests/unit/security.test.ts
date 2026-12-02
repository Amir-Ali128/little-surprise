import { describe, expect, it } from "vitest";
import { buildCsp } from "@/lib/security/csp";
import { AttemptLimiter } from "@/lib/security/rate-limit";
import {
  createSessionToken,
  gateMode,
  passwordMatches,
  readGateConfig,
  readSession,
  timingSafeEqualStr,
  verifySessionToken,
} from "@/lib/security/session";

const cfg = readGateConfig({ SITE_PASSWORD: "  midnight-angel  ", SECRET_KEY: "unit-test-secret", NODE_ENV: "production" });

describe("gate configuration", () => {
  it("fails closed in production without a password", () => {
    expect(gateMode(readGateConfig({ NODE_ENV: "production" }))).toBe("misconfigured");
    expect(gateMode(readGateConfig({ NODE_ENV: "development" }))).toBe("open-dev");
    expect(gateMode(cfg)).toBe("locked");
  });
  it("accepts the legacy ACCESS_PASSWORD variable and trims it", () => {
    expect(readGateConfig({ ACCESS_PASSWORD: " x " }).password).toBe("x");
    expect(cfg.password).toBe("midnight-angel");
  });
  it("defaults to secure cookies", () => {
    expect(cfg.cookieSecure).toBe(true);
    expect(readGateConfig({ COOKIE_SECURE: "false" }).cookieSecure).toBe(false);
  });
});

describe("password check", () => {
  it("matches exactly (after trim / NFKC) and rejects others", async () => {
    expect(await passwordMatches(cfg, "midnight-angel")).toBe(true);
    expect(await passwordMatches(cfg, " midnight-angel ")).toBe(true);
    expect(await passwordMatches(cfg, "midnight-angeL")).toBe(false);
    expect(await passwordMatches(cfg, "")).toBe(false);
    expect(await passwordMatches(readGateConfig({}), "anything")).toBe(false);
  });
  it("constant-time compare handles different lengths", () => {
    expect(timingSafeEqualStr("abc", "abc")).toBe(true);
    expect(timingSafeEqualStr("abc", "abcd")).toBe(false);
  });
});

describe("session tokens", () => {
  it("round-trips and carries a session id", async () => {
    const t = await createSessionToken(cfg, Date.now(), "abcdefgh12345678");
    const s = await readSession(cfg, t);
    expect(s?.sid).toBe("abcdefgh12345678");
  });
  it("rejects tampered, expired, foreign and malformed tokens", async () => {
    const t = await createSessionToken(cfg);
    const [v, exp, sid, sig] = t.split(".");
    expect(await verifySessionToken(cfg, `${v}.${Number(exp) + 999}.${sid}.${sig}`)).toBe(false);
    expect(await verifySessionToken(cfg, `${v}.${exp}.AAAAAAAAAAAA.${sig}`)).toBe(false);
    expect(await verifySessionToken(cfg, t, Date.now() + cfg.maxAgeSeconds * 1000 + 5000)).toBe(false);
    const other = readGateConfig({ SITE_PASSWORD: "x", SECRET_KEY: "another-secret" });
    expect(await verifySessionToken(other, t)).toBe(false);
    for (const bad of [undefined, "", "v2", "a.b.c.d", "x".repeat(500)]) expect(await verifySessionToken(cfg, bad)).toBe(false);
  });
  it("changing the password invalidates sessions when no SECRET_KEY is set", async () => {
    const a = readGateConfig({ SITE_PASSWORD: "one" });
    const b = readGateConfig({ SITE_PASSWORD: "two" });
    expect(await verifySessionToken(b, await createSessionToken(a))).toBe(false);
  });
});

describe("rate limiter", () => {
  it("allows N attempts per window, then blocks until reset", () => {
    const l = new AttemptLimiter(3, 1000);
    expect([1, 2, 3].map(() => l.hit("k", 0))).toEqual([true, true, true]);
    expect(l.hit("k", 10)).toBe(false);
    expect(l.retryAfterSeconds("k", 10)).toBe(1);
    expect(l.hit("k", 1001)).toBe(true);
    expect(l.hit("other", 10)).toBe(true);
  });
});

describe("content security policy", () => {
  it("is strict: nonce scripts, no inline/eval in production, no framing, self-only connections", () => {
    const csp = buildCsp("abc", false);
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'wasm-unsafe-eval'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("font-src 'self'");
  });
});
