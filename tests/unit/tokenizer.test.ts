import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { encode, normalize, tokenize } from "@/lib/ml/tokenizer";

interface Case {
  text: string;
  normalized: string;
  tokens: string[];
  ids: number[][];
}
const cases: Case[] = JSON.parse(readFileSync(join(__dirname, "../fixtures/tone/tokenizer_cases.json"), "utf8"));

describe("tokenizer parity with Python (ml/common.py)", () => {
  it.each(cases.map((c) => [c.text.slice(0, 30), c] as const))("%s", (_, c) => {
    expect(normalize(c.text)).toBe(c.normalized);
    expect(tokenize(c.text)).toEqual(c.tokens);
    expect(encode(c.text)).toEqual(c.ids);
  });
});
