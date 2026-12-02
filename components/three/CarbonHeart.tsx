"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { carbonTexture, roseGoldMaterial } from "./materials";

/** Extruded heart: carbon-fibre clear-coated faces, polished rose-gold bevelled edges. */
export function CarbonHeart({ position = [0, 0, 0], scale = 1, spin = true }: { position?: [number, number, number]; scale?: number; spin?: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.95);
    s.bezierCurveTo(-0.25, -0.7, -1.05, -0.2, -1.0, 0.32);
    s.bezierCurveTo(-0.95, 0.85, -0.3, 1.0, 0, 0.58);
    s.bezierCurveTo(0.3, 1.0, 0.95, 0.85, 1.0, 0.32);
    s.bezierCurveTo(1.05, -0.2, 0.25, -0.7, 0, -0.95);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 6, curveSegments: 48 });
    g.center();
    // planar UVs for the weave on the caps
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.9 + 0.5, pos.getY(i) * 0.9 + 0.5);
    return g;
  }, []);
  const mats = useMemo(() => {
    const tex = carbonTexture(512, 12);
    tex.rotation = Math.PI / 4;
    const carbon = new THREE.MeshPhysicalMaterial({ map: tex, color: "#b9bcc4", metalness: 0.4, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04 });
    return [carbon, roseGoldMaterial()];
  }, []);
  useFrame(({ clock, pointer }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.rotation.y = spin ? Math.sin(t * 0.5) * 0.55 + pointer.x * 0.3 : pointer.x * 0.2;
    ref.current.rotation.x = -0.08 + pointer.y * 0.15;
    ref.current.position.y = position[1] + Math.sin(t * 0.9) * 0.06;
    const beat = 1 + Math.max(0, Math.sin(t * 2.2)) ** 12 * 0.035;
    ref.current.scale.setScalar(scale * beat);
  });
  return <mesh ref={ref} geometry={geo} material={mats} position={position} />;
}
