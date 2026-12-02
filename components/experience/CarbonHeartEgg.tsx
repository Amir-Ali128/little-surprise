"use client";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LegacyContent } from "@/lib/content/types";

const HeartCanvas = dynamic(() => import("@/components/three/HeartCanvas"), { ssr: false });

/** V2 hidden surprise, preserved: hold the carbon heart for 3 s (or press Enter/Space). */
export function CarbonHeartEgg({ aria, easter, reduced }: { aria: string; easter: LegacyContent["easter"]; reduced: boolean }) {
  const [holding, setHolding] = useState(false);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);

  const cancel = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }, []);
  const reveal = useCallback(() => {
    cancel();
    setOpen(true);
  }, [cancel]);
  const hide = useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => close.current?.focus(), 100);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, hide]);

  return (
    <>
      <button
        ref={trigger}
        className={`carbon-heart-trigger${holding ? " holding" : ""}`}
        type="button"
        aria-label={aria}
        data-testid="carbon-heart"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          cancel();
          setHolding(true);
          timer.current = window.setTimeout(reveal, 3000);
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onPointerLeave={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            reveal();
          }
        }}
      >
        <svg className="hold-ring" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="16" pathLength={100} />
        </svg>
        <svg width="34" height="31" viewBox="0 0 100 90" aria-hidden="true">
          <defs>
            <pattern id="cfp" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="12" height="12" fill="#0b0c0f" />
              <rect width="6" height="6" fill="#2f333a" />
              <rect x="6" y="6" width="6" height="6" fill="#23262c" />
            </pattern>
            <linearGradient id="cfg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="rgba(255,255,255,.4)" />
              <stop offset=".3" stopColor="rgba(255,255,255,.05)" />
              <stop offset="1" stopColor="rgba(201,151,126,.1)" />
            </linearGradient>
          </defs>
          <path d="M50 80 C42 71 14 51 14 29 C14 13 31 8 43 20 L50 28 L57 20 C69 8 86 13 86 29 C86 51 58 71 50 80 Z" fill="url(#cfp)" />
          <path d="M50 80 C42 71 14 51 14 29 C14 13 31 8 43 20 L50 28 L57 20 C69 8 86 13 86 29 C86 51 58 71 50 80 Z" fill="url(#cfg)" opacity=".5" />
          <path d="M50 80 C42 71 14 51 14 29 C14 13 31 8 43 20 L50 28 L57 20 C69 8 86 13 86 29 C86 51 58 71 50 80 Z" fill="none" stroke="#d9a48b" strokeWidth="2.2" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.35 }}
            onClick={(e) => e.target === e.currentTarget && hide()}
          >
            <div className="glass easter-card carbon" role="dialog" aria-modal="true" aria-labelledby="easter-title" data-testid="easter">
              <div className="heart3d" aria-hidden="true">
                <HeartCanvas reduced={reduced} />
              </div>
              <div className="sr-only">{easter.heart}</div>
              <h3 id="easter-title">{easter.title}</h3>
              <p>{easter.copy}</p>
              <p className="fa">{easter.farsi}</p>
              <button ref={close} className="btn ghost" type="button" style={{ marginTop: 24 }} onClick={hide}>
                {easter.close}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
