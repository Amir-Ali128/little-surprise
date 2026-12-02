import { NextResponse, type NextRequest } from "next/server";
import { getNote } from "@/lib/notes/service";
import { SESSION_COOKIE, gateMode, readGateConfig, readSession } from "@/lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const H = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const cfg = readGateConfig();
  const mode = gateMode(cfg);
  // Defence in depth: middleware already gates this route.
  const session =
    mode === "open-dev"
      ? { sid: "local-development" }
      : await readSession(cfg, req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ success: false, error: "Yetkisiz erişim." }, { status: 401, headers: H });

  const result = await getNote(session.sid);
  if (result.ok) {
    const { tr, fa, anlam, source } = result.note;
    return NextResponse.json({ success: true, tr, fa, anlam, source }, { headers: H });
  }
  if (result.status === 429) {
    return NextResponse.json(
      { success: false, error: "Yeni not için biraz bekle.", retry_after: result.retryAfter },
      { status: 429, headers: { ...H, "Retry-After": String(result.retryAfter) } },
    );
  }
  return NextResponse.json({ success: false, error: "Mesaj şu anda hazırlanamadı." }, { status: 503, headers: H });
}
