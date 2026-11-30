import type { NextRequest } from "next/server";

/**
 * Coarse key for in-memory rate limiting only (never stored or logged).
 * Render's proxy APPENDS the real client address to X-Forwarded-For, so the rightmost
 * entry is the trustworthy one; a client-supplied value can only add entries to the left.
 */
export function clientKey(req: NextRequest): string {
  const parts = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
  return parts[parts.length - 1] || req.headers.get("x-real-ip") || "local";
}
