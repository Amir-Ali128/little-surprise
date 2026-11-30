/**
 * Neural semantic search over the EXISTING messages only. Message vectors are the frozen
 * multilingual MiniLM (teacher) embeddings computed offline; the query vector comes from
 * the distilled student encoder running in the browser. Texts are never generated or changed.
 */
export interface MessageIndex {
  keys: string[];
  /** For Persian items the vector of the Persian text and of the Turkish meaning are both kept. */
  rows: { key: string; vec: Float32Array }[];
}

export function parseIndex(meta: { keys: string[]; row_keys: string[]; dim: number }, buf: ArrayBuffer): MessageIndex {
  const all = new Float32Array(buf);
  const rows = meta.row_keys.map((key, i) => ({ key, vec: all.subarray(i * meta.dim, (i + 1) * meta.dim) }));
  return { keys: meta.keys, rows };
}

export function searchIndex(index: MessageIndex, q: Float32Array, k = 3): { key: string; score: number }[] {
  const best = new Map<string, number>();
  for (const r of index.rows) {
    let s = 0;
    for (let i = 0; i < q.length; i++) s += q[i]! * r.vec[i]!;
    if (s > (best.get(r.key) ?? -Infinity)) best.set(r.key, s);
  }
  return [...best.entries()]
    .map(([key, score]) => ({ key, score }))
    .sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1))
    .slice(0, k);
}
