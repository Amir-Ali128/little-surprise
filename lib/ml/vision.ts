import type { OrtLike, SessionLike } from "./tone";

export interface VisionMeta {
  labels: string[];
  size: number;
  mean: [number, number, number];
  std: [number, number, number];
  threshold: number;
  input: string;
  output: string;
  input_type: "float32";
}

type OrtVision = Omit<OrtLike, "Tensor"> & {
  Tensor: new (type: "float32", data: Float32Array, dims: readonly number[]) => unknown;
};

/** HWC uint8 RGB (already center-cropped & resized to size×size) -> NCHW float32, ImageNet-normalised. */
export function toTensorData(rgb: Uint8Array | Uint8ClampedArray, size: number, mean: number[], std: number[], channels = 3): Float32Array {
  const out = new Float32Array(3 * size * size);
  const plane = size * size;
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) out[c * plane + i] = (rgb[i * channels + c]! / 255 - mean[c]!) / std[c]!;
  }
  return out;
}

export function softmax(x: ArrayLike<number>): number[] {
  const m = Math.max(...Array.from(x));
  const e = Array.from(x, (v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

export class VisionModel {
  private constructor(
    private readonly ort: OrtVision,
    private readonly session: SessionLike,
    readonly meta: VisionMeta,
  ) {}

  static async create(ort: OrtVision, model: string | Uint8Array, meta: VisionMeta, providers: string[] = ["wasm"]) {
    const session = await ort.InferenceSession.create(model, { executionProviders: providers, graphOptimizationLevel: "all" });
    return new VisionModel(ort, session, meta);
  }

  async classify(rgb: Uint8Array | Uint8ClampedArray, channels = 3) {
    const { size, mean, std } = this.meta;
    const data = toTensorData(rgb, size, mean, std, channels);
    const out = await this.session.run({ [this.meta.input]: new this.ort.Tensor("float32", data, [1, 3, size, size]) });
    const probs = softmax(out[this.meta.output]!.data);
    let best = 0;
    probs.forEach((p, i) => (p > probs[best]! ? (best = i) : 0));
    const confident = probs[best]! >= this.meta.threshold;
    return { probs, label: confident ? this.meta.labels[best]! : "unsure", confidence: probs[best]! };
  }
}

/** Browser helper: decode a local File, center-crop the shortest side, resize to size×size. */
export async function fileToRgba(file: File, size: number): Promise<Uint8ClampedArray> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
  bmp.close();
  return g.getImageData(0, 0, size, size).data;
}
