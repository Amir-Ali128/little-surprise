"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageByKey } from "@/lib/content/messages";
import type { ClientGiftContent, FarsiScene, FinaleScene, NoteScene, TitledScene } from "@/lib/content/types";

interface NoteState {
  status: "idle" | "loading" | "ready" | "error";
  text?: string;
  tr?: string;
  fa?: string;
  anlam?: string;
}

function useNeighbors() {
  const [nb, setNb] = useState<Record<string, string[]> | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/models/recommend/neighbors.json", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && j && setNb(j.neighbors))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return nb;
}

export function StoryScenes({
  content,
  scene,
  reduced,
  onNext,
  selectedStar,
  onSelectStar,
  onSignatureSecret,
  constellationHint,
}: {
  content: ClientGiftContent;
  scene: number;
  reduced: boolean;
  onNext: () => void;
  selectedStar: string | null;
  onSelectStar: (k: string | null) => void;
  onSignatureSecret: () => void;
  constellationHint: string;
}) {
  const L = content.legacy;
  const S = L.noteStatus;
  const [note, setNote] = useState<NoteState>({ status: "idle" });
  const loading = useRef(false);
  const taps = useRef<number[]>([]);
  const neighbors = useNeighbors();

  const fetchNote = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setNote((n) => ({ ...n, status: "loading", text: S.loading }));
    try {
      const res = await fetch("/api/note", { headers: { Accept: "application/json" }, cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 429 && data.retry_after) setNote((n) => ({ ...n, status: n.tr ? "ready" : "error", text: S.wait.replace("{s}", String(data.retry_after)) }));
        else setNote({ status: "error", text: data.error || S.failed });
        return;
      }
      setNote({ status: "ready", tr: data.tr, fa: data.fa, anlam: data.anlam });
    } catch {
      setNote({ status: "error", text: S.offline });
    } finally {
      loading.current = false;
    }
  }, [S]);

  useEffect(() => {
    if (scene === 4 && note.status === "idle") void fetchNote();
  }, [scene, note.status, fetchNote]);

  const t = reduced ? { duration: 0.01 } : { duration: 0.75, ease: [0.2, 0.8, 0.2, 1] as const };
  const data = L.scenes[scene]!;
  const selected = selectedStar ? messageByKey(content.messages, selectedStar) : null;
  const similar = selectedStar && neighbors?.[selectedStar] ? neighbors[selectedStar]!.slice(0, 3) : [];

  const next = (label: string) => (
    <div className="scene-actions">
      <button className="btn ghost" type="button" onClick={onNext} data-testid="next">
        {label} <span className="arrow">→</span>
      </button>
    </div>
  );

  return (
    <div className="story">
      <AnimatePresence mode="wait">
        <motion.article
          key={scene}
          className="glass scene"
          data-scene={scene}
          initial={{ opacity: 0, y: 16, scale: 0.988, filter: reduced ? "none" : "blur(6px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: reduced ? "none" : "blur(4px)" }}
          transition={t}
        >
          {scene === 0 || scene === 1 || scene === 3 ? (
            <Titled s={data as TitledScene} next={next} />
          ) : scene === 2 ? (
            <>
              <div className="scene-index">{(data as FarsiScene).index}</div>
              <p className="farsi-large fa" lang="fa">
                {(data as FarsiScene).farsi}
              </p>
              <p className="meaning">{(data as FarsiScene).meaning}</p>
              {next((data as FarsiScene).next)}
            </>
          ) : scene === 4 ? (
            <>
              <div className="scene-index">{(data as NoteScene).index}</div>
              <h2>
                <span className="lead">{(data as NoteScene).titleLead}</span>
              </h2>
              <div className="ai-card" aria-live="polite" data-testid="ai-card">
                <div className="ai-label">{(data as NoteScene).aiLabel}</div>
                {note.tr ? (
                  <div>
                    <div className="ai-tr">{note.tr}</div>
                    <div className="ai-fa fa" lang="fa">
                      {note.fa}
                    </div>
                    <div className="ai-meaning">{note.anlam}</div>
                    {note.text && note.status === "ready" && <p className="ai-status" style={{ marginTop: 10 }}>{note.text}</p>}
                  </div>
                ) : (
                  <p className="ai-status">
                    {note.status === "loading" || note.status === "idle" ? (
                      <>
                        {(data as NoteScene).loading} <span className="dots"><i /><i /><i /></span>
                      </>
                    ) : (
                      note.text
                    )}
                  </p>
                )}
              </div>
              {selected ? (
                <div className="whisper" data-testid="star-message">
                  <span className={selected.lang === "fa" ? "fa" : undefined} lang={selected.lang}>
                    {selected.text}
                  </span>
                  {selected.meaning && <span style={{ display: "block", marginTop: 6, color: "var(--muted)", fontSize: "0.95rem" }}>{selected.meaning}</span>}
                  {similar.length > 0 && (
                    <div className="chips" style={{ marginTop: 12 }}>
                      {similar.map((k) => (
                        <button key={k} className="chip" type="button" onClick={() => onSelectStar(k)} lang={k.startsWith("fa") ? "fa" : "tr"}>
                          ✦ {messageByKey(content.messages, k)?.meaning ?? messageByKey(content.messages, k)?.text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="hint" style={{ fontSize: "0.98rem" }}>{constellationHint}</p>
              )}
              <div className="scene-actions">
                <button className="btn ghost" type="button" onClick={fetchNote} disabled={note.status === "loading"} data-testid="new-note">
                  {(data as NoteScene).newNote}
                </button>
                <button className="btn ghost" type="button" onClick={onNext} data-testid="next">
                  {(data as NoteScene).next} <span className="arrow">→</span>
                </button>
              </div>
            </>
          ) : (
            <Finale
              s={data as FinaleScene}
              onSignature={() => {
                const now = Date.now();
                taps.current = [...taps.current.filter((x) => now - x < 1200), now];
                if (taps.current.length >= 3) {
                  taps.current = [];
                  onSignatureSecret();
                }
              }}
            />
          )}
        </motion.article>
      </AnimatePresence>
      <div className="progress" aria-hidden="true">
        {L.scenes.map((_, i) => (
          <span key={i} className={i === scene ? "active" : undefined} />
        ))}
      </div>
      <div className="footer-note">{L.footer}</div>
    </div>
  );
}

function Titled({ s, next }: { s: TitledScene; next: (label: string) => React.ReactNode }) {
  return (
    <>
      <div className="scene-index">{s.index}</div>
      <h2>
        {s.leadFirst ? (
          <>
            <span className="lead">{s.titleLead}</span>
            <br />
            {s.titleRest}
          </>
        ) : (
          <>
            {s.titleRest}
            <br />
            <span className="lead">{s.titleLead}</span>
          </>
        )}
      </h2>
      <p className="scene-copy">{s.copy}</p>
      {next(s.next)}
    </>
  );
}

function Finale({ s, onSignature }: { s: FinaleScene; onSignature: () => void }) {
  return (
    <>
      <div className="final-mark fa">{s.mark}</div>
      <div className="scene-index">{s.index}</div>
      <h2 className="metal-text" style={{ display: "inline-block" }}>
        {s.title}
      </h2>
      <p className="scene-copy">{s.copy}</p>
      <div className="signature" onClick={onSignature} data-testid="signature">
        {s.signature}
      </div>
      <div className="teaser">
        <span>{s.teaserMark}</span>
        {s.teaser}
      </div>
    </>
  );
}
