/**
 * Python ↔ JavaScript inference parity. The same wrappers the browser uses
 * (lib/ml/tone.ts, lib/ml/vision.ts) run here on onnxruntime-node against outputs
 * recorded by the Python pipeline (ml/tone/export.py, ml/vision/pipeline.py).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as ort from "onnxruntime-node";
import { describe, expect, it } from "vitest";
import { ToneModel, type OrtLike, type ToneMeta } from "@/lib/ml/tone";
import { VisionModel, type VisionMeta } from "@/lib/ml/vision";

const root = join(__dirname, "..", "..");
const read = (p: string) => readFileSync(join(root, p));
const has = (p: string) => existsSync(join(root, p));

describe.runIf(has("public/models/tone/model.onnx"))("tone / semantic encoder", () => {
  const meta = (): ToneMeta => JSON.parse(read("public/models/tone/meta.json").toString());
  const cases = (): { text: string; probs: number[]; embedding_head: number[]; embedding_norm: number }[] =>
    JSON.parse(read("tests/fixtures/tone/onnx_cases.json").toString());
  it("matches Python ONNX outputs for every fixture", async () => {
    const model = await ToneModel.create(ort as unknown as OrtLike, new Uint8Array(read("public/models/tone/model.onnx")), meta(), ["cpu"]);
    for (const c of cases()) {
      const r = await model.run(c.text);
      expect(r.pSoft).toBeCloseTo(c.probs[1]!, 4);
      Array.from(r.embedding.slice(0, 16)).forEach((v, i) => expect(v).toBeCloseTo(c.embedding_head[i]!, 4));
      expect(Math.hypot(...Array.from(r.embedding))).toBeCloseTo(c.embedding_norm, 3);
    }
  });
  it("says 'unsure' for empty input instead of guessing", async () => {
    const model = await ToneModel.create(ort as unknown as OrtLike, new Uint8Array(read("public/models/tone/model.onnx")), meta(), ["cpu"]);
    expect((await model.run("")).label).toBe("unsure");
  });
});

describe.runIf(has("public/models/vision/model.onnx"))("vision classifier", () => {
  it("matches Python ONNX probabilities on 224×224 fixtures", async () => {
    const meta: VisionMeta = JSON.parse(read("public/models/vision/meta.json").toString());
    const cases: { file: string; label: string; probs: number[] }[] = JSON.parse(read("tests/fixtures/vision/expected.json").toString());
    const model = await VisionModel.create(ort as never, new Uint8Array(read("public/models/vision/model.onnx")), meta, ["cpu"]);
    for (const c of cases) {
      const rgb = new Uint8Array(read(`tests/fixtures/vision/${c.file}`));
      const r = await model.classify(rgb, 3);
      r.probs.forEach((p, i) => expect(p).toBeCloseTo(c.probs[i]!, 4));
    }
  });
});
