import { beforeEach, describe, expect, it } from "vitest";
import messages from "@/data/messages.json";
import { _resetNoteState, fallbackNote, getNote } from "@/lib/notes/service";
import { parseLegacyFormat, validateNote } from "@/lib/notes/validate";

describe("AI note validation", () => {
  const ok = { tr: "Bazı akşamlar sessizce güzel geçer.", fa: "شب‌ها با تو آرام است", anlam: "Geceler seninle sakin." };
  it("accepts a natural bilingual note", () => expect(validateNote(ok)).toEqual(ok));
  it("rejects forbidden, possessive or pressuring phrases", () => {
    expect(validateNote({ ...ok, tr: "Sen benimsin, bunu bil." })).toBeNull();
    expect(validateNote({ ...ok, tr: "Sonsuza kadar sonsuz bir his." })).toBeNull();
    expect(validateNote({ ...ok, anlam: "Kader bizi buldu." })).toBeNull();
  });
  it("rejects wrong scripts, emoji, markup and links", () => {
    expect(validateNote({ ...ok, fa: "Latin text only" })).toBeNull();
    expect(validateNote({ ...ok, tr: "سلام دوست من عزیز" })).toBeNull();
    expect(validateNote({ ...ok, tr: "Güzel bir gün 🌹 olsun." })).toBeNull();
    expect(validateNote({ ...ok, tr: "<b>Merhaba</b> güzel gün" })).toBeNull();
    expect(validateNote({ ...ok, tr: "Bak https://example.com güzel" })).toBeNull();
  });
  it("rejects missing or overlong fields", () => {
    expect(validateNote({ tr: ok.tr, fa: ok.fa })).toBeNull();
    expect(validateNote({ ...ok, tr: "a".repeat(400) })).toBeNull();
  });
  it("still understands the V2 TR/FA/ANLAM text format", () => {
    expect(parseLegacyFormat(`TR: ${ok.tr}\nFA: ${ok.fa}\nANLAM: ${ok.anlam}`)).toEqual(ok);
    expect(parseLegacyFormat("TR: yarım")).toBeNull();
  });
});

describe("note service (offline)", () => {
  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    _resetNoteState();
  });

  it("falls back to ORIGINAL messages, unchanged", () => {
    const n = fallbackNote(new Set())!;
    expect(messages.turkish.map((m) => m.text)).toContain(n.tr);
    const fa = messages.farsi.find((m) => m.text === n.fa)!;
    expect(fa.meaning).toBe(n.anlam);
  });

  it("enforces the 12 s cooldown per session and avoids duplicates", async () => {
    const t0 = 1_000_000;
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const r = await getNote("session-a", t0 + i * 13_000);
      expect(r.ok).toBe(true);
      if (r.ok) {
        const key = `${r.note.tr}|${r.note.fa}`;
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        expect(r.note.source).toBe("fallback");
      }
    }
    const blocked = await getNote("session-a", t0 + 20 * 13_000 - 12_000);
    expect(blocked).toEqual({ ok: false, status: 429, retryAfter: expect.any(Number) });
    expect((await getNote("session-b", t0)).ok).toBe(true);
  });
});
