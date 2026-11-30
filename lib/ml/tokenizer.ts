/**
 * TypeScript twin of ml/common.py (tokenizer spec v1). Must stay byte-identical:
 * tests/unit/tokenizer.test.ts checks it against fixtures produced by Python.
 */
export const BUCKETS = 32768;
export const MAX_TOKENS = 64;
export const MAX_FEATS = 24;

const UNIFY: Record<string, string> = { "ي": "ی", "ى": "ی", "ك": "ک", "ة": "ه" };
const WORD = /[\p{L}\p{N}\p{M}‌]/u;
const SYMBOL = /\p{So}/u;

export function normalize(text: string): string {
  let out = "";
  for (const ch0 of text.normalize("NFKC")) {
    const ch = UNIFY[ch0] ?? ch0;
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x064b && cp <= 0x065f) || cp === 0x0670 || cp === 0x0640) continue;
    out += ch;
  }
  return out.toLowerCase();
}

export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let buf = "";
  for (const ch of normalize(text)) {
    if (WORD.test(ch)) {
      buf += ch;
      continue;
    }
    if (buf) {
      tokens.push(buf);
      buf = "";
    }
    if (ch === "!" || ch === "?" || SYMBOL.test(ch)) tokens.push(ch);
  }
  if (buf) tokens.push(buf);
  return tokens
    .map((t) => t.replace(/^‌+|‌+$/g, ""))
    .filter((t) => t.length > 0)
    .slice(0, MAX_TOKENS);
}

export function features(token: string): string[] {
  const feats = [`w:${token}`];
  const chars = Array.from(`<${token}>`);
  for (const n of [3, 4, 5]) {
    for (let i = 0; i + n <= chars.length; i++) {
      feats.push(chars.slice(i, i + n).join(""));
      if (feats.length >= MAX_FEATS) return feats;
    }
  }
  return feats;
}

const utf8 = new TextEncoder();

export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (const b of utf8.encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Ragged [tokens][features] ids in 1..BUCKETS. */
export function encode(text: string): number[][] {
  return tokenize(text).map((t) => features(t).map((f) => (fnv1a(f) % BUCKETS) + 1));
}

/** Dense [1, T, MAX_FEATS] int64 buffer for ONNX (T >= 1). */
export function toInputIds(encoded: number[][]): { data: BigInt64Array; dims: [number, number, number] } {
  const T = Math.max(1, encoded.length);
  const data = new BigInt64Array(T * MAX_FEATS);
  encoded.forEach((ids, t) => ids.forEach((id, f) => (data[t * MAX_FEATS + f] = BigInt(id))));
  return { data, dims: [1, T, MAX_FEATS] };
}
