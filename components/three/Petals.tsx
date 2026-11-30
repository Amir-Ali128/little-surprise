"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ease, useReduced } from "./motion";

/** Black-rose petals with rose-gold sheen, falling slowly (instanced, one draw call). */
export function Petals({ count, visible }: { count: number; visible: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const reduced = useReduced();
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI, 0, Math.PI * 0.6);
    g.scale(1, 1.3, 0.4);
    return g;
  }, []);
  const mat = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#120b0d", sheen: 1, sheenColor: new THREE.Color("#e2a48c"), sheenRoughness: 0.3, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    [],
  );
  const seeds = useMemo(() => {
    let s = 9;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: count }, () => ({ x: (r() - 0.5) * 9, z: -r() * 5, y: r() * 8, sp: 0.2 + r() * 0.3, rot: r() * 6, sw: r() * 6 }));
  }, [count]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }, dt) => {
    mat.opacity += ((visible ? 0.95 : 0) - mat.opacity) * ease(reduced, dt, 1.2);
    if (!mesh.current) return;
    mesh.current.visible = mat.opacity > 0.01;
    if (!mesh.current.visible) return;
    const t = clock.elapsedTime;
    seeds.forEach((p, i) => {
      const y = 4.5 - ((p.y + t * p.sp) % 8);
      o.position.set(p.x + Math.sin(t * 0.7 + p.sw) * 0.4, y, p.z);
      o.rotation.set(t * 0.8 + p.rot, t * 0.5 + p.rot, Math.sin(t + p.sw));
      o.updateMatrix();
      mesh.current!.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geo, mat, count]} frustumCulled={false} />;
}
