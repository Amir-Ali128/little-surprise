/**
 * Validation for AI-written notes. Anything that fails is discarded and the
 * offline fallback (original messages) is used instead.
 */
export interface Note {
  tr: string;
  fa: string;
  anlam: string;
}

/** Phrases the V2 system prompt forbids, plus possessive / pressuring forms. */
const FORBIDDEN = [
  "sonsuz",
  "kader",
  "sensiz yaşayamam",
  "benimsin",
  "sensiz",
  "seni seviyorum",
  "zorundasın",
  "beni unutma",
];

const PERSIAN = /[؀-ۿ]/;
const LATIN_TR = /[A-Za-zçğıöşüÇĞİÖŞÜ]/;
const EMOJI = /\p{Extended_Pictographic}/u;
const MARKUP = /[<>`{}[\]]|https?:|www\./i;

export function cleanLine(s: string): string {
  return s.replace(/\s+/g, " ").replace(/^["“”'«»\s]+|["“”'«»\s]+$/g, "").trim();
}

export function validateNote(raw: { tr?: unknown; fa?: unknown; anlam?: unknown }): Note | null {
  if (typeof raw.tr !== "string" || typeof raw.fa !== "string" || typeof raw.anlam !== "string") return null;
  const note = { tr: cleanLine(raw.tr), fa: cleanLine(raw.fa), anlam: cleanLine(raw.anlam) };
  if (note.tr.length < 8 || note.tr.length > 220) return null;
  if (note.fa.length < 3 || note.fa.length > 160) return null;
  if (note.anlam.length < 3 || note.anlam.length > 200) return null;
  if (!LATIN_TR.test(note.tr) || PERSIAN.test(note.tr)) return null;
  if (!PERSIAN.test(note.fa) || /[A-Za-z]/.test(note.fa)) return null;
  if (!LATIN_TR.test(note.anlam)) return null;
  for (const v of Object.values(note)) {
    if (EMOJI.test(v) || MARKUP.test(v)) return null;
    const lower = v.toLocaleLowerCase("tr");
    if (FORBIDDEN.some((f) => lower.includes(f))) return null;
  }
  // The V2 prompt asks for 1-2 Turkish sentences and one Persian sentence.
  if ((note.tr.match(/[.!?…]+(\s|$)/g) ?? []).length > 3) return null;
  return note;
}

/** V2-compatible plain-text parser ("TR: / FA: / ANLAM:"), kept for robustness. */
export function parseLegacyFormat(text: string): Note | null {
  const fields: Record<string, string> = { TR: "", FA: "", ANLAM: "" };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    for (const key of Object.keys(fields)) {
      if (line.startsWith(`${key}:`)) fields[key] = line.slice(key.length + 1).trim();
    }
  }
  return validateNote({ tr: fields.TR, fa: fields.FA, anlam: fields.ANLAM });
}
