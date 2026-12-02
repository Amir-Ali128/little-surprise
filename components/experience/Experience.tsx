"use client";
import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StarSpec } from "@/components/three/Constellation";
import { ATMOSPHERES, sceneAtmosphere } from "@/lib/atmosphere";
import { MidnightAudio } from "@/lib/audio/engine";
import type { AtmosphereId, ClientGiftContent } from "@/lib/content/types";
import { BUDGETS, detectQuality, webglAvailable, type QualityBudget } from "@/lib/perf";
import { resolveAtmosphere } from "@/lib/personalization/recommend";
import { CarbonHeartEgg } from "./CarbonHeartEgg";
import { Envelope } from "./Envelope";
import { StoryScenes } from "./StoryScenes";
import { TopBar } from "./TopBar";

const MidnightCanvas = dynamic(() => import("@/components/three/MidnightCanvas"), { ssr: false });
const LabDrawer = dynamic(() => import("@/components/lab/LabDrawer"), { ssr: false });

type Phase = "box" | "envelope" | "angel" | "story";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function Experience({ content, stars }: { content: ClientGiftContent; stars: StarSpec[] }) {
  const L = content.legacy;
  const V = content.v3;
  const systemReduced = usePrefersReducedMotion();
  const [calm, setCalm] = useState<boolean | null>(null);
  const reduced = calm ?? systemReduced;

  const [budget, setBudget] = useState<QualityBudget>(BUDGETS.mid);
  const [gl, setGl] = useState<boolean | null>(null);
  useEffect(() => {
    setBudget(BUDGETS[detectQuality()]);
    setGl(webglAvailable());
  }, []);

  const [phase, setPhase] = useState<Phase>("box");
  const [boxOpen, setBoxOpen] = useState(false);
  const [scene, setScene] = useState(0);
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [labOpen, setLabOpen] = useState(false);
  const [manualAtmo, setManualAtmo] = useState<AtmosphereId | null>(null);
  const [prefAtmo, setPrefAtmo] = useState<AtmosphereId | null>(null);
  const [aiAtmo, setAiAtmo] = useState<AtmosphereId | null>(null);
  const [flare, setFlare] = useState(0);

  const audio = useRef<MidnightAudio | null>(null);
  const [music, setMusic] = useState(false);
  const [fx, setFx] = useState(false);
  useEffect(() => {
    audio.current = new MidnightAudio();
    return () => audio.current?.dispose();
  }, []);

  const sceneDefault: AtmosphereId = phase === "story" ? sceneAtmosphere(scene) : "obsidian";
  const resolved = resolveAtmosphere({ manual: manualAtmo, preference: prefAtmo, ai: aiAtmo, sceneDefault });
  const atmosphere = ATMOSPHERES[resolved.id];

  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty("--accent", atmosphere.accent);
    r.setProperty("--accent-glow", atmosphere.accentGlow);
    audio.current?.setBrightness(resolved.id === "dawn" ? 0.85 : resolved.id === "roseGarden" ? 0.65 : 0.45);
  }, [atmosphere, resolved.id]);

  // ── phase flow (original V2 order: envelope → angel reveal → story; the gift box is new) ──
  const openBox = useCallback(() => {
    if (boxOpen) return;
    setBoxOpen(true);
    audio.current?.chime(76);
    window.setTimeout(() => setPhase("envelope"), reduced ? 250 : 2300);
  }, [boxOpen, reduced]);

  const afterEnvelope = useCallback(() => {
    setPhase("angel");
    window.setTimeout(() => setPhase("story"), reduced ? 400 : 3200);
  }, [reduced]);

  const goTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= L.scenes.length) return;
      setScene(i);
      audio.current?.chime(i % 2 ? 79 : 83);
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    },
    [L.scenes.length, reduced],
  );

  const toggleMusic = useCallback(async () => {
    const next = !music;
    setMusic(next);
    await audio.current?.setMusic(next);
  }, [music]);
  const toggleFx = useCallback(async () => {
    const next = !fx;
    setFx(next);
    await audio.current?.setFx(next);
    if (next) audio.current?.chime(81);
  }, [fx]);

  const view = phase === "story" ? "story" : phase;
  const fade = reduced ? { duration: 0.01 } : { duration: 0.8, ease: [0.2, 0.8, 0.2, 1] as const };

  const starsWithFlare = useMemo(() => stars, [stars]);

  return (
    <>
      {gl === false ? (
        <div className="static-sky" aria-hidden="true" />
      ) : gl ? (
        <MidnightCanvas
          view={view}
          scene={flare % 2 === 1 && phase === "story" ? 0 : scene}
          atmosphere={atmosphere}
          budget={budget}
          reduced={reduced}
          boxOpen={boxOpen}
          onBoxOpen={openBox}
          stars={starsWithFlare}
          selectedStar={selectedStar}
          onSelectStar={setSelectedStar}
        />
      ) : null}
      <div className="vignette" aria-hidden="true" />

      <TopBar
        label={L.stageLabel}
        v3={V}
        music={music}
        fx={fx}
        calm={reduced}
        audioSupported={!!audio.current?.supported}
        onMusic={toggleMusic}
        onFx={toggleFx}
        onCalm={() => setCalm(!reduced)}
        onLab={() => setLabOpen(true)}
        showLab={phase === "story"}
      />

      <main id="experience">
        <AnimatePresence mode="wait">
          {phase === "box" && (
            <motion.div key="box" className="phase-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              <div>
                <p className="eyebrow" lang="en">{L.login.eyebrow}</p>
                {/* Accessible, keyboard-friendly way to open the 3D box */}
                <button className="btn" type="button" onClick={openBox} disabled={boxOpen} data-testid="open-box">
                  {V.giftBoxHint} ✦
                </button>
              </div>
            </motion.div>
          )}
          {phase === "envelope" && (
            <motion.div key="env" className="stage" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={fade}>
              <Envelope content={L.envelope} reduced={reduced} onSeal={() => audio.current?.seal()} onDone={afterEnvelope} />
            </motion.div>
          )}
          {phase === "angel" && (
            <motion.div
              key="angel"
              className="phase-overlay"
              style={{ placeItems: "center" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ ...fade, delay: reduced ? 0 : 0.9 }}
              role="img"
              aria-label={L.angelAria}
            >
              <div className="angel-word" style={{ marginTop: "48vh" }}>
                {L.angelWord}
              </div>
            </motion.div>
          )}
          {phase === "story" && (
            <motion.div key="story" className="stage" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
              <StoryScenes
                content={content}
                scene={scene}
                reduced={reduced}
                onNext={() => goTo(scene + 1)}
                selectedStar={selectedStar}
                onSelectStar={setSelectedStar}
                onSignatureSecret={() => {
                  setFlare((f) => f + 1);
                  audio.current?.chime(88);
                  window.setTimeout(() => setFlare((f) => f + 1), 2600);
                }}
                constellationHint={V.lab.constellationHint}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {phase !== "box" && <CarbonHeartEgg aria={L.carbonHeartAria} easter={L.easter} reduced={reduced} />}

      {labOpen && (
        <LabDrawer
          v3={V}
          messages={content.messages}
          manual={manualAtmo}
          resolved={resolved}
          onManual={setManualAtmo}
          onPreference={setPrefAtmo}
          onAi={setAiAtmo}
          onClose={() => setLabOpen(false)}
        />
      )}
    </>
  );
}
