import { NextResponse, type NextRequest } from "next/server";
import { clientKey } from "@/lib/security/client-key";
import { isSameOrigin } from "@/lib/security/origin";
import { AttemptLimiter } from "@/lib/security/rate-limit";
import {
  SESSION_COOKIE,
  cookieOptions,
  createSessionToken,
  gateMode,
  passwordMatches,
  readGateConfig,
} from "@/lib/security/session";
import { LOGIN_ERRORS } from "@/lib/content/public";

export const runtime = "nodejs";

// V2 parity: 6 attempts per minute per client, plus a global ceiling against distributed guessing.
const perClient = new AttemptLimiter(6, 60_000);
const global = new AttemptLimiter(60, 60_000);

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return json({ success: false, error: LOGIN_ERRORS.wrong }, 403);
  const cfg = readGateConfig();
  if (gateMode(cfg) !== "locked") return json({ success: false, error: LOGIN_ERRORS.notConfigured }, 503);

  const key = clientKey(req);
  if (!global.hit("all") || !perClient.hit(key)) {
    const retry = Math.max(1, perClient.retryAfterSeconds(key));
    return json({ success: false, error: LOGIN_ERRORS.tooMany, retry_after: retry }, 429, { "Retry-After": String(retry) });
  }

  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > 2048) return json({ success: false, error: LOGIN_ERRORS.wrong }, 413);
  let supplied = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    supplied = typeof body.password === "string" ? body.password.slice(0, 256) : "";
  } catch {
    supplied = "";
  }
  if (!supplied.trim()) return json({ success: false, error: LOGIN_ERRORS.empty }, 400);

  if (!(await passwordMatches(cfg, supplied))) return json({ success: false, error: LOGIN_ERRORS.wrong }, 401);

  perClient.reset(key);
  const res = json({ success: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(cfg), cookieOptions(cfg));
  return res;
}
