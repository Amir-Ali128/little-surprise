/** Builds the Content-Security-Policy for a request nonce. */
export function buildCsp(nonce: string, isDev: boolean): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'wasm-unsafe-eval' lets ONNX Runtime Web compile its WebAssembly; nothing else is eval'd.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'wasm-unsafe-eval'", ...(isDev ? ["'unsafe-eval'"] : [])],
    // Framer Motion animates via inline style attributes.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:"],
    "media-src": ["'self'", "blob:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...(isDev ? ["ws:", "wss:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "object-src": ["'none'"],
    "manifest-src": ["'self'"],
  };
  // No `upgrade-insecure-requests`: HTTPS is enforced by HSTS on real deployments,
  // and it would break local `next start` over http://localhost.
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}
