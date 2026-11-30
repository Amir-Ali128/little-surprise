"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ease, useReduced } from "./motion";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Procedural black rose head: concentric layers of cupped petals (bowl segments of a
 * sphere). Inner layers are tall and curl inward, outer layers open wider. One merged
 * geometry, rendered instanced.
 */
function roseHeadGeometry(): THREE.BufferGeometry {
  const layers = [
    { r: 0.05, ys: 2.0, ts: 0.36, n: 3, flare: 0 },
    { r: 0.075, ys: 1.8, ts: 0.38, n: 4, flare: 0 },
    { r: 0.1, ys: 1.55, ts: 0.42, n: 5, flare: 0.08 },
    { r: 0.125, ys: 1.3, ts: 0.47, n: 5, flare: 0.2 },
    { r: 0.15, ys: 1.05, ts: 0.52, n: 6, flare: 0.32 },
  ];
  const petals: THREE.BufferGeometry[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  let phase = 0;
  layers.forEach((L, k) => {
    const span = ((Math.PI * 2) / L.n) * 1.38;
    for (let i = 0; i < L.n; i++) {
      const g = new THREE.SphereGeometry(L.r, 20, 12, 0, span, Math.PI * L.ts, Math.PI * (0.97 - L.ts));
      g.scale(1, L.ys, 1);
      g.translate(0, L.r * L.ys * 0.97, 0);
      const H = L.r * L.ys * (1 + Math.cos(Math.PI * L.ts));
      const p = g.getAttribute("position") as THREE.BufferAttribute;
      for (let j = 0; j < p.count; j++) {
        let x = p.getX(j);
        let y = p.getY(j);
        let z = p.getZ(j);
        const t = Math.min(1, Math.max(0, y / H));
        const u = (Math.atan2(x, z) / span + 1) % 1; // position across the petal
        const tip = 1 - 0.22 * Math.pow(2 * u - 1, 2); // rounded petal tips
        if (t > 0.55) y *= 1 - ((1 - tip) * (t - 0.55)) / 0.45;
        const taper = 0.45 + 0.55 * Math.min(1, t / 0.4); // narrow base (calyx)
        const flare = 1 + L.flare * Math.max(0, t - 0.5) * 2; // outer petals roll outward
        x *= taper * flare;
        z *= taper * flare;
        p.setXYZ(j, x, y, z);
      }
      g.rotateY(phase + (i * Math.PI * 2) / L.n + (k % 2) * 0.3);
      petals.push(g);
    }
    phase += golden * (k + 1);
  });
  const merged = mergeGeometries(petals)!;
  merged.computeVertexNormals();
  return merged;
}

export function RoseGarden({ count, rim, visible }: { count: number; rim: string; visible: boolean }) {
  const heads = useRef<THREE.InstancedMesh>(null);
  const stems = useRef<THREE.InstancedMesh>(null);
  const group = useRef<THREE.Group>(null);
  const reduced = useReduced();
  const head = useMemo(roseHeadGeometry, []);
  const stem = useMemo(() => new THREE.CylinderGeometry(0.012, 0.018, 1, 6), []);
  const petalMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#0a0608"),
        roughness: 0.5,
        metalness: 0.05,
        sheen: 0.55,
        sheenColor: new THREE.Color(rim),
        sheenRoughness: 0.45,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.45,
        side: THREE.DoubleSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const groundMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uRim: { value: new THREE.Color(rim) } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uRim; varying vec2 vP;
          void main(){
            float d = length(vP) / 9.0;
            float pool = exp(-pow(length(vP - vec2(0.0, -1.5)) / 3.2, 2.0));
            vec3 col = vec3(0.018, 0.014, 0.016) + uRim * pool * 0.07;
            gl_FragColor = vec4(col, smoothstep(1.0, 0.45, d) * 0.96);
          }`,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const stemMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#121512", roughness: 0.7 }), []);

  const layout = useMemo(() => {
    let s = 77;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: count }, (_, i) => {
      const ring = i / count;
      const a = i * 2.39996 + rnd() * 0.4;
      const r = 1.2 + Math.sqrt(ring) * 3.6;
      return {
        x: Math.cos(a) * r * 1.35,
        z: -1.2 - Math.abs(Math.sin(a)) * r - rnd() * 0.5,
        h: 0.55 + rnd() * 0.75,
        tilt: (rnd() - 0.5) * 0.5,
        yaw: rnd() * Math.PI * 2,
        s: 1.1 + rnd() * 0.7,
        phase: rnd() * Math.PI * 2,
      };
    });
  }, [count]);

  const tmp = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }, dt) => {
    if (group.current) {
      const target = visible ? 1 : 0;
      const cur = group.current.scale.y;
      const next = cur + (target - cur) * ease(reduced, dt, 1.8);
      group.current.scale.setScalar(Math.max(0.0001, next));
      group.current.visible = next > 0.01;
      if (!group.current.visible) return;
    }
    (petalMat.sheenColor as THREE.Color).lerp(new THREE.Color(rim), 0.04);
    const t = clock.elapsedTime;
    layout.forEach((r, i) => {
      const sway = Math.sin(t * 0.6 + r.phase) * 0.05;
      tmp.position.set(r.x, -1.6 + r.h / 2, r.z);
      tmp.rotation.set(0, 0, r.tilt * 0.3 + sway * 0.5);
      tmp.scale.set(1, r.h, 1);
      tmp.updateMatrix();
      stems.current?.setMatrixAt(i, tmp.matrix);
      tmp.position.set(r.x + Math.sin(r.tilt * 0.3 + sway * 0.5) * -r.h * 0.5, -1.6 + r.h, r.z);
      tmp.rotation.set(0.38 + r.tilt * 0.6, r.yaw + t * 0.02, sway);
      tmp.scale.setScalar(r.s);
      tmp.updateMatrix();
      heads.current?.setMatrixAt(i, tmp.matrix);
    });
    if (heads.current) heads.current.instanceMatrix.needsUpdate = true;
    if (stems.current) stems.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <instancedMesh ref={stems} args={[stem, stemMat, count]} frustumCulled={false} />
      <instancedMesh ref={heads} args={[head, petalMat, count]} frustumCulled={false} />
      {/* obsidian ground: a soft rose pool of light that fades into the night */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.6, -3]} material={groundMat}>
        <circleGeometry args={[9, 64]} />
      </mesh>
    </group>
  );
}
