import { encode, MAX_FEATS, toInputIds } from "./tokenizer";

/** Minimal structural type so the same wrapper runs with onnxruntime-web and onnxruntime-node. */
export interface OrtLike {
  Tensor: new (type: "int64", data: BigInt64Array, dims: readonly number[]) => unknown;
  InferenceSession: { create(model: string | Uint8Array, opts?: object): Promise<SessionLike> };
}
export interface SessionLike {
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: ArrayLike<number> | Float32Array; dims: readonly number[] }>>;
}

export interface ToneMeta {
  labels: ["heavy", "soft"];
  threshold: number;
  embedding_dim: number;
  input: string;
  outputs: { probs: string; embedding: string; attention: string };
  max_feats: number;
}

export interface ToneResult {
  pSoft: number;
  label: "soft" | "heavy" | "unsure";
  confidence: number;
  embedding: Float32Array;
  tokens: number;
}

export class ToneModel {
  private constructor(
    private readonly ort: OrtLike,
    private readonly session: SessionLike,
    readonly meta: ToneMeta,
  ) {}

  static async create(ort: OrtLike, model: string | Uint8Array, meta: ToneMeta, providers: string[] = ["wasm"]): Promise<ToneModel> {
    if (meta.max_feats !== MAX_FEATS) throw new Error("tokenizer/model mismatch");
    const session = await ort.InferenceSession.create(model, { executionProviders: providers, graphOptimizationLevel: "all" });
    return new ToneModel(ort, session, meta);
  }

  async run(text: string): Promise<ToneResult> {
    const enc = encode(text);
    const { data, dims } = toInputIds(enc);
    const out = await this.session.run({ [this.meta.input]: new this.ort.Tensor("int64", data, dims) });
    const probs = out[this.meta.outputs.probs]!.data as Float32Array;
    const emb = Float32Array.from(out[this.meta.outputs.embedding]!.data as Float32Array);
    const pSoft = probs[1]!;
    const confidence = Math.max(pSoft, 1 - pSoft);
    const label = enc.length === 0 || confidence < this.meta.threshold ? "unsure" : pSoft >= 0.5 ? "soft" : "heavy";
    return { pSoft, label, confidence, embedding: emb, tokens: enc.length };
  }
}
