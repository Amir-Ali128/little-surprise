"use client";
/**
 * Lazy ONNX Runtime Web loader. WebAssembly backend, single thread (no cross-origin
 * isolation needed), binaries self-hosted under /ort (copied at install time).
 */
export type Ort = typeof import("onnxruntime-web");
let ortPromise: Promise<Ort> | null = null;

export function loadOrt(): Promise<Ort> {
  ortPromise ??= import("onnxruntime-web").then((ort) => {
    ort.env.wasm.wasmPaths = "/ort/";
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    return ort;
  });
  return ortPromise;
}
