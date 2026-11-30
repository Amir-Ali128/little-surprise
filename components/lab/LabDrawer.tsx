"use client";
import { motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { ATMOSPHERES } from "@/lib/atmosphere";
import { messageByKey } from "@/lib/content/messages";
import type { AtmosphereId, MessageDb, V3Content } from "@/lib/content/types";
import { loadOrt } from "@/lib/ml/runtime";
import { parseIndex, searchIndex, type MessageIndex } from "@/lib/ml/semantic";
import { TfidfIndex, type TfidfModel } from "@/lib/ml/tfidf";
import { ToneModel, type OrtLike, type ToneMeta } from "@/lib/ml/tone";
import { VisionModel, fileToRgba, type VisionMeta } from "@/lib/ml/vision";
import { recommendAtmosphere, type Preferences } from "@/lib/personalization/recommend";

/** Visual-only mapping. Tone never changes text and is never shown as an emotion. */
const TONE_TO_ATMOSPHERE = { soft: "roseGarden", heavy: "obsidian" } as const;
const IMAGE_TO_ATMOSPHERE: Record<string, AtmosphereId> = { roses: "roseGarden", other_flowers: "dawn", not_flower: "constellation" };
const IDS = Object.keys(ATMOSPHERES) as AtmosphereId[];

type Status = "idle" | "loading" | "ready" | "failed";

export default function LabDrawer({
  v3,
  messages,
  manual,
  resolved,
  onManual,
  onPreference,
  onAi,
  onClose,
}: {
  v3: V3Content;
  messages: MessageDb;
  manual: AtmosphereId | null;
  resolved: { id: AtmosphereId; source: string };
  onManual: (id: AtmosphereId | null) => void;
  onPreference: (id: AtmosphereId | null) => void;
  onAi: (id: AtmosphereId | null) => void;
  onClose: () => void;
}) {
  const T = v3.lab;
  const [prefs, setPrefs] = useState<Preferences>({});
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [tone, setTone] = useState<{ label: "soft" | "heavy" | "unsure"; confidence: number } | null>(null);
  const [neural, setNeural] = useState<{ key: string; score: number }[]>([]);
  const [lexical, setLexical] = useState<{ key: string; score: number }[]>([]);
  const [img, setImg] = useState<{ label: string; confidence: number } | null>(null);
  const [imgStatus, setImgStatus] = useState<Status>("idle");
  const tone$ = useRef<Promise<{ model: ToneModel; index: MessageIndex; tfidf: TfidfIndex }> | null>(null);
  const vision$ = useRef<Promise<VisionModel> | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Visitor text lives only in this component's memory; it is cleared on close.
  useEffect(() => () => setText(""), []);

  const loadTone = useCallback(() => {
    tone$.current ??= (async () => {
      const [ort, meta, idxMeta, idxBuf, tf] = await Promise.all([
        loadOrt(),
        fetch("/models/tone/meta.json").then((r) => r.json() as Promise<ToneMeta>),
        fetch("/models/recommend/message_index.json").then((r) => r.json()),
        fetch("/models/recommend/message_index.bin").then((r) => r.arrayBuffer()),
        fetch("/models/recommend/tfidf.json").then((r) => r.json() as Promise<TfidfModel>),
      ]);
      const model = await ToneModel.create(ort as unknown as OrtLike, "/models/tone/model.onnx", meta);
      return { model, index: parseIndex(idxMeta, idxBuf), tfidf: new TfidfIndex(tf) };
    })();
    return tone$.current;
  }, []);

  const analyse = async () => {
    const q = text.trim().slice(0, 400);
    if (!q) return;
    setStatus("loading");
    try {
      const { model, index, tfidf } = await loadTone();
      const r = await model.run(q);
      setTone({ label: r.label, confidence: r.confidence });
      setNeural(searchIndex(index, r.embedding, 3));
      setLexical(tfidf.search(q, 3).filter((x) => x.score > 0));
      onAi(r.label === "unsure" ? null : TONE_TO_ATMOSPHERE[r.label]);
      setStatus("ready");
    } catch {
      tone$.current = null;
      setStatus("failed");
    }
  };

  const classify = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) return;
    setImgStatus("loading");
    try {
      vision$.current ??= (async () => {
        const [ort, meta] = await Promise.all([loadOrt(), fetch("/models/vision/meta.json").then((r) => r.json() as Promise<VisionMeta>)]);
        return VisionModel.create(ort as never, "/models/vision/model.onnx", meta);
      })();
      const model = await vision$.current;
      const rgba = await fileToRgba(file, model.meta.size);
      const r = await model.classify(rgba, 4);
      setImg({ label: r.label, confidence: r.confidence });
      onAi(r.label === "unsure" ? null : IMAGE_TO_ATMOSPHERE[r.label] ?? null);
      setImgStatus("ready");
    } catch {
      vision$.current = null;
      setImgStatus("failed");
    }
  };

  const setPref = <K extends keyof Preferences>(k: K, v: Preferences[K]) => {
    const next = { ...prefs, [k]: prefs[k] === v ? undefined : v };
    setPrefs(next);
    onPreference(recommendAtmosphere(next)?.id ?? null);
  };

  const label = (key: string) => {
    const m = messageByKey(messages, key);
    if (!m) return null;
    return (
      <li key={key}>
        <span className={m.lang === "fa" ? "fa" : undefined} lang={m.lang}>
          {m.text}
        </span>
        {m.meaning && <span className="sub">{m.meaning}</span>}
      </li>
    );
  };

  const prefRow = (k: keyof Preferences, opts: Record<string, string>) => (
    <div style={{ marginTop: 12 }}>
      <span className="field-label">{opts.label}</span>
      <div className="chips">
        {Object.entries(opts)
          .filter(([o]) => o !== "label")
          .map(([o, l]) => (
            <button key={o} className="chip" type="button" aria-pressed={prefs[k] === o} onClick={() => setPref(k, o as never)}>
              {l}
            </button>
          ))}
      </div>
    </div>
  );

  return (
    <>
      <motion.div className="overlay" style={{ zIndex: 54, background: "rgba(4,4,7,.4)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.aside
        className="glass drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lab-title"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
        data-testid="lab"
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 id="lab-title">{T.title}</h3>
          <button ref={closeBtn} className="btn ghost" type="button" onClick={onClose}>
            {T.close}
          </button>
        </div>
        <p className="note">{T.intro}</p>

        <section>
          <span className="field-label">{v3.atmosphere.title}</span>
          <div className="chips">
            <button className="chip" type="button" aria-pressed={manual === null} onClick={() => onManual(null)}>
              {v3.atmosphere.auto}
            </button>
            {IDS.map((id) => (
              <button key={id} className="chip" type="button" aria-pressed={manual === id} onClick={() => onManual(id)}>
                {v3.atmosphere.names[id]}
              </button>
            ))}
          </div>
          <p className="note" style={{ marginTop: 10 }}>
            {v3.atmosphere.names[resolved.id]}
          </p>
        </section>

        <section>
          <span className="field-label">{T.prefsTitle}</span>
          {prefRow("light", T.prefs.light)}
          {prefRow("feel", T.prefs.feel)}
          {prefRow("motif", T.prefs.motif)}
        </section>

        <section>
          <label htmlFor="lab-text">{T.textLabel}</label>
          <input
            id="lab-text"
            className="text-input"
            value={text}
            maxLength={400}
            autoComplete="off"
            placeholder={T.textPlaceholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void analyse()}
            dir="auto"
          />
          <button className="btn ghost" type="button" style={{ marginTop: 10 }} onClick={() => void analyse()} disabled={status === "loading" || !text.trim()} data-testid="lab-analyse">
            {status === "loading" ? T.loadingModel : T.textAction}
          </button>
          <p className="note" style={{ marginTop: 8 }}>
            {T.toneNote}
          </p>
          {status === "failed" && <p className="note">{T.modelFailed}</p>}
          {status === "ready" && tone && (
            <div data-testid="lab-results" data-confidence={tone.confidence.toFixed(6)}>
              <p className="note" style={{ marginTop: 10 }}>
                {T.toneTitle}: {T.tone[tone.label]} · {Math.round(tone.confidence * 100)}%
              </p>
              <div className="meter">
                <i style={{ width: `${Math.round(tone.confidence * 100)}%` }} />
              </div>
              <p className="field-label" style={{ marginTop: 16 }}>
                {T.similar} · {v3.lab.neural}
              </p>
              <ul className="result-list">{neural.map((n) => label(n.key))}</ul>
              {lexical.length > 0 && (
                <>
                  <p className="field-label" style={{ marginTop: 16 }}>
                    {T.similar} · {v3.lab.lexical}
                  </p>
                  <ul className="result-list">{lexical.map((n) => label(n.key))}</ul>
                </>
              )}
            </div>
          )}
        </section>

        <section>
          <label htmlFor="lab-image">{T.imageLabel}</label>
          <input id="lab-image" type="file" accept="image/*" className="text-input" onChange={(e) => void classify(e.target.files?.[0])} />
          <p className="note" style={{ marginTop: 8 }}>
            {T.imageNote}
          </p>
          {imgStatus === "loading" && <p className="note">{T.loadingModel}</p>}
          {imgStatus === "failed" && <p className="note">{T.modelFailed}</p>}
          {imgStatus === "ready" && img && (
            <p className="note" data-testid="lab-image-result">
              {T.image[img.label as keyof typeof T.image] ?? img.label} · {Math.round(img.confidence * 100)}%
            </p>
          )}
        </section>
      </motion.aside>
    </>
  );
}
