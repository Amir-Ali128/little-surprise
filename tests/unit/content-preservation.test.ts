/**
 * Content preservation regression tests.
 *
 * The V2 template and backend are frozen in tests/fixtures/legacy (hash-pinned below).
 * Every visible sentence of V2 must exist verbatim in content/gift.config.ts, in the
 * same scene order, and the message database must be byte-identical.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { gift } from "@/content/gift.config";
import { SYSTEM_PROMPT, USER_PROMPT } from "@/lib/notes/prompt";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

const LEGACY_HTML_SHA = "59d3699cdcbfdb64a3467a399e0124170823b1cffddc4dd895ce0abab1804155";
const MESSAGES_SHA = "572741d7649bb33ee88a2407c0d600a9e96c8970694286854ef7cc4e08bbd9cb";
/** Purely decorative glyphs rendered by components rather than stored as text. */
const DECORATIVE = new Set(["→"]);

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collectStrings(v, out));
  return out;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

function legacyVisibleText(): string[] {
  const html = read("tests/fixtures/legacy/index.v2.html").toString("utf8");
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  doc.querySelectorAll("script,style").forEach((n) => n.remove());
  const texts: string[] = [norm(doc.title)];
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = norm(n.textContent ?? "");
    if (t) texts.push(t);
  }
  doc.querySelectorAll("[placeholder],[aria-label]").forEach((el) => {
    for (const a of ["placeholder", "aria-label"]) {
      const v = el.getAttribute(a);
      if (v) texts.push(norm(v));
    }
  });
  return texts;
}

function legacyScriptStrings(): string[] {
  const html = read("tests/fixtures/legacy/index.v2.html").toString("utf8");
  const script = html.slice(html.lastIndexOf("<script>"));
  // Visitor-facing Turkish strings in the V2 script (status / error messages).
  return Array.from(script.matchAll(/"([^"\n]*[çğıöşüÇĞİÖŞÜ…✦][^"\n]*)"/g), (m) => m[1]!).map(norm);
}

const configStrings = new Set(collectStrings(gift.legacy).map(norm));

describe("frozen legacy fixtures", () => {
  it("V2 template fixture is unmodified", () => {
    expect(sha(read("tests/fixtures/legacy/index.v2.html"))).toBe(LEGACY_HTML_SHA);
  });
  it("message database is byte-identical to V2", () => {
    expect(sha(read("data/messages.json"))).toBe(MESSAGES_SHA);
  });
});

describe("content preservation", () => {
  it("every visible V2 sentence exists verbatim in the protected config", () => {
    const missing = legacyVisibleText().filter((t) => !DECORATIVE.has(t) && !configStrings.has(t));
    expect(missing).toEqual([]);
  });

  it("every visitor-facing V2 script string exists verbatim", () => {
    const strings = legacyScriptStrings().map((s) => s.replace('" + data.retry_after + "', "{s}"));
    const missing = strings.filter((s) => {
      if (configStrings.has(s)) return false;
      // The V2 retry message was built by concatenation: "Yeni not için " + n + " saniye bekle ✦"
      if (s === "Yeni not için" || s === "saniye bekle ✦") return !configStrings.has("Yeni not için {s} saniye bekle ✦");
      return true;
    });
    expect(missing).toEqual([]);
  });

  it("every V2 backend visitor message exists verbatim", () => {
    const py = read("tests/fixtures/legacy/app.v2.py").toString("utf8");
    const errors = Array.from(py.matchAll(/"error": "([^"]+)"/g), (m) => m[1]!);
    expect(errors.length).toBeGreaterThan(5);
    const missing = errors.filter((e) => !configStrings.has(e));
    expect(missing).toEqual([]);
  });

  it("story scenes keep their original order", () => {
    const visible = legacyVisibleText();
    const order = gift.legacy.scenes.map((s) => s.index);
    const positions = order.map((i) => visible.indexOf(i));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("scene headings keep their original line order", () => {
    const html = read("tests/fixtures/legacy/index.v2.html").toString("utf8");
    for (const scene of gift.legacy.scenes) {
      if (!("titleLead" in scene) || !("titleRest" in scene)) continue;
      const lead = html.indexOf(scene.titleLead);
      const rest = html.indexOf(scene.titleRest);
      expect(lead).toBeGreaterThan(0);
      expect(rest).toBeGreaterThan(0);
      expect(lead < rest).toBe(scene.leadFirst);
    }
  });

  it("the AI system prompt and request are preserved verbatim from V2", () => {
    const py = read("tests/fixtures/legacy/app.v2.py").toString("utf8");
    const m = py.match(/SYSTEM_PROMPT = """([\s\S]*?)"""/);
    expect(m?.[1]).toBe(SYSTEM_PROMPT);
    expect(py).toContain('"Bu ziyaret için yeni ve özgün bir not yaz. "');
    expect(USER_PROMPT.startsWith("Bu ziyaret için yeni ve özgün bir not yaz. Öncekilerden farklı, sade ve sıcak olsun.")).toBe(true);
  });

  it("messages are exposed unchanged", () => {
    const raw = JSON.parse(read("data/messages.json").toString("utf8"));
    expect(gift.messages).toEqual(raw);
  });
});

describe("public entrance strings", () => {
  it("match the protected config exactly", async () => {
    const pub = await import("@/lib/content/public");
    const { errors, ...login } = gift.legacy.login;
    expect(pub.LOGIN).toEqual(login);
    expect(pub.LOGIN_ERRORS).toEqual(errors);
    expect(pub.DOCUMENT_TITLE).toBe(gift.legacy.documentTitle);
  });
});
