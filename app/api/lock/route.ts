import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/security/origin";
import { SESSION_COOKIE, cookieOptions, readGateConfig } from "@/lib/security/session";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ success: false }, { status: 403 });
  const res = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(readGateConfig()), maxAge: 0 });
  return res;
}
