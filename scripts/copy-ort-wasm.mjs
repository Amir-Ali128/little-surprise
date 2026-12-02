// Copies the ONNX Runtime Web WebAssembly binaries into public/ort so they are
// served from our own origin (no third-party CDN, compatible with our CSP).
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const src = join(process.cwd(), "node_modules", "onnxruntime-web", "dist");
const dest = join(process.cwd(), "public", "ort");

if (!existsSync(src)) {
  console.warn("[copy-ort-wasm] onnxruntime-web not installed yet; skipping.");
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
const wanted = readdirSync(src).filter(
  (f) => /^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f),
);
for (const f of wanted) cpSync(join(src, f), join(dest, f));
console.warn(`[copy-ort-wasm] copied ${wanted.length} files to public/ort`);
