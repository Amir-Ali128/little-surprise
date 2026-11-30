import type { NextRequest } from "next/server";

/** The origin the browser actually used (honours a reverse proxy's forwarded headers). */
export function requestOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host") || req.nextUrl.host;
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || req.nextUrl.protocol.replace(":", "") || "http";
  return `${proto === "https" ? "https" : "http"}://${host}`;
}

/**
 * Rejects cross-site form posts. Prefers the browser-controlled Sec-Fetch-Site
 * header; falls back to comparing Origin with the host. Requests carrying
 * neither header (non-browser clients) are allowed — they cannot ride on a
 * visitor's SameSite=Strict cookie anyway.
 */
export function isSameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  if (!origin) return true;
  if (origin === "null") return false;
  try {
    return new URL(origin).host === new URL(requestOrigin(req)).host;
  } catch {
    return false;
  }
}
