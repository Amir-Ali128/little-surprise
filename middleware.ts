import { NextResponse, type NextRequest } from "next/server";
import { buildCsp } from "@/lib/security/csp";
import { requestOrigin } from "@/lib/security/origin";
import { SESSION_COOKIE, gateMode, readGateConfig, verifySessionToken } from "@/lib/security/session";

/**
 * Private access gate + per-request CSP nonce.
 *
 * Every route (story page, models, API) needs a valid signed session cookie,
 * except the entrance page, its unlock API, robots.txt, the favicon, the
 * self-hosted fonts and Next's static JS/CSS chunks — none of which contain
 * personal content (verified after every build by scripts/check-bundle-privacy.mjs).
 */
const PUBLIC_PATHS = ["/unlock", "/api/unlock", "/robots.txt", "/favicon.svg", "/fonts"];

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const cfg = readGateConfig();
  const mode = gateMode(cfg);

  if (!isPublic(pathname)) {
    const ok =
      mode === "open-dev" ||
      (mode === "locked" && (await verifySessionToken(cfg, req.cookies.get(SESSION_COOKIE)?.value)));
    if (!ok) {
      const isPage = req.headers.get("accept")?.includes("text/html") ?? false;
      if (!isPage || pathname.startsWith("/api/")) {
        return new NextResponse(JSON.stringify({ success: false, error: "Yetkisiz erişim." }), {
          status: 401,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow, noarchive",
          },
        });
      }
      return NextResponse.redirect(new URL("/unlock", requestOrigin(req)), 307);
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, process.env.NODE_ENV !== "production");
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  const isAsset = /^\/(models|ort|fonts)\//.test(pathname);
  res.headers.set("Cache-Control", isAsset ? "private, max-age=86400" : "private, no-store");
  return res;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image).*)" }],
};
