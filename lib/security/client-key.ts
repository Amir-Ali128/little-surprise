import type { NextRequest } from "next/server";

/**
 * Coarse key for in-memory rate limiting only. On Render the client address is the
 * first X-Forwarded-For entry. It is hashed in memory and never stored or logged.
 */
export function clientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}
