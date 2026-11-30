"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ReducedCtx } from "./motion";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Atmosphere } from "@/lib/atmosphere";
import type { QualityBudget } from "@/lib/perf";
import { Butterflies } from "./Butterflies";
import { CarbonHeart } from "./CarbonHeart";
import { Constellation, type StarSpec } from "./Constellation";
import { GiftBox } from "./GiftBox";
import { ParticleWings } from "./ParticleWings";
import { Petals } from "./Petals";
import { RoseGarden } from "./RoseGarden";
import { Starfield } from "./Starfield";

export type View = "entrance" | "box" | "envelope" | "angel" | "story";

export interface CanvasProps {
  view: View;
  scene: number;
  atmosphere: Atmosphere;
  budget: QualityBudget;
  reduced: boolean;
  boxOpen?: boolean;
  onBoxOpen?: () => void;
  stars?: StarSpec[];
  selectedStar?: string | null;
  onSelectStar?: (key: string) => void;
}

const CAMERA: Record<string, { pos: [number, number, number]; look: [number, number, number] }> = {
  entrance: { pos: [0, 0.4, 7.5], look: [0, 0.6, 0] },
  box: { pos: [0, 1.1, 6.0], look: [0, 0.25, 0] },
  envelope: { pos: [0, 0.6, 8.5], look: [0, 0.6, 0] },
  angel: { pos: [0, 0.6, 5.6], look: [0, 0.65, 0] },
  s0: { pos: [0, 0.8, 6.2], look: [0, 0.6, 0] },
  s1: { pos: [0, 0.9, 4.6], look: [0, -0.4, -2.2] },
  s2: { pos: [0, 0.8, 5.4], look: [0, 1.2, -3] },
  s3: { pos: [1.2, 1.1, 5.0], look: [0, 0.0, 0] },
  s4: { pos: [0, 0.9, 5.4], look: [0, 1.0, -3] },
  s5: { pos: [0, 0.4, 5.2], look: [0, 0.3, 0] },
};

function Rig({ id, reduced }: { id: string; reduced: boolean }) {
  const look = useMemo(() => new THREE.Vector3(), []);
  const { camera, size } = useThree();
  useFrame(({ pointer }, dt) => {
    const c = CAMERA[id] ?? CAMERA.entrance!;
    // portrait screens: pull the camera back so wings and the box fit the width
    const aspect = size.width / Math.max(1, size.height);
    const pull = Math.min(1.9, Math.max(1, 0.95 / aspect));
    const k = reduced ? 1 : Math.min(1, dt * 1.1);
    const par = reduced ? 0 : 0.25;
    camera.position.lerp(new THREE.Vector3(c.pos[0] + pointer.x * par, c.pos[1] + pointer.y * par * 0.6, c.look[2] + (c.pos[2] - c.look[2]) * pull), k);
    look.lerp(new THREE.Vector3(...c.look), k);
    camera.lookAt(look);
  });
  return null;
}

function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Lights({ atmosphere }: { atmosphere: Atmosphere }) {
  return (
    <>
      <ambientLight intensity={0.12} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} color={atmosphere.light} />
      <pointLight position={[-3, 1.5, 2]} intensity={8} distance={12} color={atmosphere.rim} />
      <pointLight position={[0, 2.5, -4]} intensity={10} distance={14} color="#8f5f50" />
    </>
  );
}

function Scenes(p: CanvasProps) {
  const id = p.view === "story" ? `s${p.scene}` : p.view;
  const a = p.atmosphere;
  const s = p.view === "story" ? p.scene : -1;
  const wingsGather = p.view === "angel" || s === 0 || s === 5 ? 1 : p.view === "envelope" ? 0.35 : p.view === "box" && p.boxOpen ? 0.25 : 0;
  const wingsVisible = p.view === "angel" || p.view === "box" || p.view === "envelope" || s === 0 || s === 5 || p.view === "entrance";
  return (
    <>
      <color attach="background" args={[a.fog]} />
      <fog attach="fog" args={[a.fog, 9, 30]} />
      <Environment />
      <Lights atmosphere={a} />
      <Rig id={id} reduced={p.reduced} />
      <Starfield count={p.budget.stars} dust={p.budget.dust} brightness={a.starBrightness * (s === 2 || s === 4 ? 1.35 : 1)} color={a.accent} />
      {wingsVisible && (
        <ParticleWings
          count={p.budget.wingParticles}
          gather={p.view === "entrance" ? 0.0 : wingsGather}
          energy={a.particleEnergy}
          color={a.rim}
          position={s === 5 ? [0, -0.25, -1.4] : p.view === "box" ? [0, 0.2, -1.6] : [0, -0.2, 0]}
          scale={s === 5 ? 1.25 : 1}
        />
      )}
      {(p.view === "box" || s === 3) && (
        <GiftBox
          open={p.view === "box" ? !!p.boxOpen : true}
          onOpen={p.onBoxOpen}
          interactive={p.view === "box"}
          position={s === 3 ? [0, -0.55, 0] : [0, -0.4, 0]}
          scale={s === 3 ? 0.9 : 1}
        />
      )}
      <RoseGarden count={p.budget.roses} rim={a.rim} visible={s === 1 || s === 5} />
      <Butterflies count={p.budget.butterflies} visible={s === 1} />
      {p.stars && p.stars.length > 0 && (
        <Constellation
          stars={p.stars}
          selected={p.selectedStar ?? null}
          onSelect={p.onSelectStar}
          visible={s === 2 || s === 4}
          interactive={s === 4}
          color={a.accent}
        />
      )}
      {s === 5 && <CarbonHeart position={[0, 0.35, 0.6]} scale={0.75} />}
      <Petals count={p.budget.petals} visible={s === 5 || s === 1} />
    </>
  );
}

/** In reduced-motion (demand) mode, render a couple of frames whenever the scene changes. */
function Invalidate({ deps }: { deps: unknown[] }) {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
    const t = window.setTimeout(() => invalidate(), 60);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return null;
}

export default function MidnightCanvas(props: CanvasProps) {
  return (
    <div className="canvas-layer" aria-hidden="true">
      <Canvas
        dpr={props.budget.dpr}
        frameloop={props.reduced ? "demand" : "always"}
        camera={{ fov: 42, near: 0.1, far: 80, position: [0, 0.4, 7.5] }}
        gl={{ antialias: props.budget.quality !== "low", powerPreference: "high-performance", alpha: false }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.05;
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <ReducedCtx.Provider value={props.reduced}>
          <Scenes {...props} />
          {props.reduced && <Invalidate deps={[props.view, props.scene, props.atmosphere.id, props.boxOpen, props.selectedStar]} />}
        </ReducedCtx.Provider>
      </Canvas>
    </div>
  );
}
