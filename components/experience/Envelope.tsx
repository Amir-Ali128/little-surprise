"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import type { LegacyContent } from "@/lib/content/types";

/** Premium envelope: the wax seal splits, the flap opens in 3D, the letter rises. */
export function Envelope({
  content,
  reduced,
  onSeal,
  onDone,
}: {
  content: LegacyContent["envelope"];
  reduced: boolean;
  onSeal: () => void;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const t = (s: number) => (reduced ? 0.01 : s);

  const start = () => {
    if (open) return;
    setOpen(true);
    onSeal();
    window.setTimeout(onDone, reduced ? 300 : 2300);
  };

  return (
    <div className="envelope-stage">
      <div className="envelope-wrap">
        <motion.div
          className="envelope"
          initial={{ rotateX: 12, y: 10 }}
          animate={open ? { rotateX: 0, y: 30, scale: 0.98 } : { rotateX: 8, y: [0, -6, 0] }}
          transition={open ? { duration: t(1.2), ease: [0.2, 0.8, 0.2, 1] } : { duration: t(5), repeat: reduced ? 0 : Infinity, ease: "easeInOut" }}
        >
          <motion.div
            className="letter"
            animate={open ? { y: "-46%" } : { y: "26%" }}
            transition={{ duration: t(1.3), delay: t(0.55), ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div style={{ textAlign: "center" }}>
              <div className="mini-fa fa">{content.miniFarsi}</div>
              <div className="rule" />
              <p>{content.preview}</p>
            </div>
          </motion.div>
          <div className="pocket" />
          <div className="edge-line" />
          <motion.div
            className="flap"
            animate={open ? { rotateX: 178, opacity: 0.35 } : { rotateX: 0, opacity: 1 }}
            transition={{ duration: t(1), delay: t(0.18), ease: [0.2, 0.8, 0.2, 1] }}
            style={{ zIndex: open ? 1 : 5 }}
          />
          <div className="wax" aria-hidden="true">
            <motion.div
              className="half left"
              animate={open ? { x: -26, y: 30, rotate: -38, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
              transition={{ duration: t(0.9), ease: [0.3, 0.7, 0.2, 1] }}
            >
              <span>{content.seal}</span>
            </motion.div>
            <motion.div
              className="half right"
              animate={open ? { x: 26, y: 34, rotate: 42, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
              transition={{ duration: t(0.9), ease: [0.3, 0.7, 0.2, 1] }}
            >
              <span aria-hidden="true">{content.seal}</span>
            </motion.div>
          </div>
        </motion.div>
      </div>
      <p className="caption">{content.caption}</p>
      <button className="btn" type="button" style={{ marginTop: 20, minWidth: 210 }} onClick={start} disabled={open} data-testid="open-letter">
        {open ? content.opening : content.button}
      </button>
    </div>
  );
}
