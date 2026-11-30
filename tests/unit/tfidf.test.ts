import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TfidfIndex, analyzer, type TfidfModel } from "@/lib/ml/tfidf";

const root = join(__dirname, "..", "..");
const model: TfidfModel = JSON.parse(readFileSync(join(root, "public/models/recommend/tfidf.json"), "utf8"));
const cases: { query: string; grams: string[]; top: [string, number][] }[] = JSON.parse(
  readFileSync(join(root, "tests/fixtures/recommend/tfidf_cases.json"), "utf8"),
);

describe("TF-IDF recommender parity with scikit-learn", () => {
  const idx = new TfidfIndex(model);
  it.each(cases.map((c) => [c.query || "(empty)", c] as const))("%s", (_, c) => {
    expect(analyzer(c.query)).toEqual(c.grams);
    const got = idx.search(c.query, 5);
    if (c.top.every(([, s]) => s === 0)) {
      expect(got.every((g) => g.score === 0)).toBe(true);
      return;
    }
    expect(got.map((g) => g.key)).toEqual(c.top.map(([k]) => k));
    got.forEach((g, i) => expect(g.score).toBeCloseTo(c.top[i]![1], 5));
  });
});
