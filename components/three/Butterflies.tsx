"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { roseGoldMaterial } from "./materials";

function wingShape(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.1, 0.32, 0.46, 0.42, 0.5, 0.2);
  s.bezierCurveTo(0.52, 0.06, 0.32, 0.02, 0.22, -0.02);
  s.bezierCurveTo(0.36, -0.1, 0.36, -0.32, 0.18, -0.3);
  s.bezierCurveTo(0.08, -0.28, 0.02, -0.12, 0, 0);
  const g = new THREE.ShapeGeometry(s, 16);
  return g;
}

/** Rose-gold butterflies drifting on smooth Lissajous paths with flapping wings. */
export function Butterflies({ count, visible }: { count: number; visible: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const geo = useMemo(wingShape, []);
  const mat = useMemo(() => {
    const m = roseGoldMaterial();
    m.side = THREE.DoubleSide;
    m.roughness = 0.3;
    return m;
  }, []);
  const params = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        ax: 1.6 + (i % 3) * 0.7,
        ay: 0.5 + (i % 2) * 0.35,
        az: 0.8 + (i % 4) * 0.3,
        sp: 0.12 + i * 0.023,
        ph: i * 1.7,
        cz: -1.4 - (i % 3) * 0.8,
        s: 0.22 + (i % 3) * 0.05,
      })),
    [count],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    params.forEach((p, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.visible = visible;
      if (!visible) return;
      const k = t * p.sp + p.ph;
      const x = Math.sin(k) * p.ax;
      const y = 0.2 + Math.sin(k * 1.7) * p.ay;
      const z = p.cz + Math.cos(k * 0.8) * p.az;
      const dx = Math.cos(k) * p.ax;
      g.position.set(x, y, z);
      g.rotation.set(0.35, Math.atan2(dx, 0.6) + Math.PI / 2, Math.sin(k) * 0.2);
      g.scale.setScalar(p.s);
      const flap = Math.sin(t * 9 + p.ph * 3) * 0.9;
      const [l, r] = g.children as THREE.Object3D[];
      if (l && r) {
        l.rotation.y = flap;
        r.rotation.y = Math.PI - flap;
      }
    });
  });

  return (
    <group>
      {params.map((_, i) => (
        <group key={i} ref={(el) => void (refs.current[i] = el)}>
          <mesh geometry={geo} material={mat} />
          <mesh geometry={geo} material={mat} />
        </group>
      ))}
    </group>
  );
}
