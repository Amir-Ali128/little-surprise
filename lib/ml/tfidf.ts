import { tokenize } from "./tokenizer";

/** TypeScript twin of the analyzer + TF-IDF transform in ml/recommend/build_tfidf.py. */
export interface TfidfModel {
  version: number;
  keys: string[];
  vocab: string[];
  idf: number[];
  docs: [number, number][][];
}

export function analyzer(text: string): string[] {
  const grams: string[] = [];
  for (const tok of tokenize(text)) {
    const chars = Array.from(tok);
    if (chars.length === 1 && !/[\p{L}\p{N}]/u.test(tok)) continue;
    const p = Array.from(` ${tok} `);
    for (const n of [2, 3, 4]) for (let i = 0; i + n <= p.length; i++) grams.push(p.slice(i, i + n).join(""));
  }
  return grams;
}

export class TfidfIndex {
  private readonly index: Map<string, number>;
  constructor(private readonly model: TfidfModel) {
    this.index = new Map(model.vocab.map((g, i) => [g, i]));
  }

  /** sublinear tf * idf, l2-normalised; unknown grams are ignored (as in sklearn). */
  vector(text: string): Map<number, number> {
    const counts = new Map<number, number>();
    for (const g of analyzer(text)) {
      const j = this.index.get(g);
      if (j !== undefined) counts.set(j, (counts.get(j) ?? 0) + 1);
    }
    const v = new Map<number, number>();
    let norm = 0;
    for (const [j, c] of counts) {
      const w = (1 + Math.log(c)) * this.model.idf[j]!;
      v.set(j, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm);
    if (norm > 0) for (const [j, w] of v) v.set(j, w / norm);
    return v;
  }

  search(text: string, k = 5): { key: string; score: number }[] {
    const q = this.vector(text);
    const scored = this.model.docs.map((doc, i) => {
      let s = 0;
      for (const [j, w] of doc) s += w * (q.get(j) ?? 0);
      return { key: this.model.keys[i]!, score: s, i };
    });
    scored.sort((a, b) => b.score - a.score || a.i - b.i);
    return scored.slice(0, k).map(({ key, score }) => ({ key, score }));
  }
}
