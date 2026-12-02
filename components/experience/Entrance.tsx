"use client";
import { motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ATMOSPHERES } from "@/lib/atmosphere";
import { LOGIN, LOGIN_ERRORS } from "@/lib/content/public";
import { BUDGETS, detectQuality, webglAvailable, type QualityBudget } from "@/lib/perf";

const MidnightCanvas = dynamic(() => import("@/components/three/MidnightCanvas"), { ssr: false });

/** Cinematic password-protected entrance. Only non-personal entrance text is public. */
export function Entrance() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [budget, setBudget] = useState<QualityBudget>(BUDGETS.low);
  const [gl, setGl] = useState<boolean | null>(null);
  const [reduced, setReduced] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setBudget(BUDGETS[detectQuality()]);
    setGl(webglAvailable());
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    if (!password.trim()) {
      setError(LOGIN_ERRORS.empty);
      input.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || LOGIN_ERRORS.wrong);
        setBusy(false);
        return;
      }
      setPassword("");
      setLeaving(true);
      window.setTimeout(() => window.location.assign("/"), reduced ? 50 : 650);
    } catch {
      setError(LOGIN_ERRORS.network);
      setBusy(false);
    }
  }

  return (
    <>
      {gl ? (
        <MidnightCanvas view="entrance" scene={0} atmosphere={ATMOSPHERES.obsidian} budget={budget} reduced={reduced} />
      ) : (
        <div className="static-sky" aria-hidden="true" />
      )}
      <div className="vignette" aria-hidden="true" />
      <main className="stage">
        <motion.section
          className="entrance"
          initial={{ opacity: 0, y: 18 }}
          animate={leaving ? { opacity: 0, y: -10, filter: "blur(6px)" } : { opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0.01 : 0.9, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <div className="seal-ring" aria-hidden="true">
            {LOGIN.seal}
          </div>
          <div className="eyebrow" lang="en">{LOGIN.eyebrow}</div>
          <h1 className="metal-text fa" lang="fa">
            {LOGIN.title}
          </h1>
          <p className="subtitle">{LOGIN.subtitle}</p>
          <form onSubmit={submit} noValidate style={{ width: "min(100%, 340px)", margin: "0 auto" }}>
            <input
              ref={input}
              className="password"
              type="password"
              name="password"
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={LOGIN.placeholder}
              aria-label={LOGIN.ariaLabel}
              aria-invalid={!!error}
              aria-describedby="login-error"
              maxLength={256}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button className="btn" type="submit" disabled={busy} style={{ width: "100%", marginTop: 14 }} data-testid="enter">
              {LOGIN.button}
            </button>
            <p className="form-error" id="login-error" role="status" aria-live="polite">
              {error}
            </p>
          </form>
        </motion.section>
      </main>
    </>
  );
}
