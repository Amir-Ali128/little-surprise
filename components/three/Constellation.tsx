"use client";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ease, useReduced } from "./motion";
import { POINT_FRAG } from "./materials";

export interface StarSpec {
  key: string;
  cluster: number;
}

/** Deterministic dome layout: each semantic cluster becomes one constellation. */
export function layoutStars(stars: StarSpec[]): THREE.Vector3[] {
  const clusters = Math.max(1, ...stars.map((s) => s.cluster + 1));
  const counters = new Array(clusters).fill(0);
  const sizes = new Array(clusters).fill(0);
  stars.forEach((s) => sizes[s.cluster]++);
  return stars.map((s, i) => {
    const c = s.cluster;
    const idx = counters[c]++;
    const ca = (c / clusters) * Math.PI * 1.6 - Math.PI * 0.8;
    const cx = Math.sin(ca) * 4.2;
    const cy = 1.0 + Math.cos(c * 2.1) * 1.1;
    const ga = idx * 2.39996 + c;
    const gr = 0.25 + Math.sqrt(idx / Math.max(1, sizes[c])) * 0.95;
    const jitter = Math.sin(i * 12.9898) * 0.08;
    return new THREE.Vector3(cx + Math.cos(ga) * gr + jitter, cy + Math.sin(ga) * gr * 0.75, -3.2 - Math.cos(ca) * 0.8 + jitter);
  });
}

export function Constellation({
  stars,
  selected,
  onSelect,
  visible,
  interactive,
  color,
}: {
  stars: StarSpec[];
  selected: string | null;
  onSelect?: (key: string) => void;
  visible: boolean;
  interactive: boolean;
  color: string;
}) {
  const group = useRef<THREE.Group>(null);
  const reduced = useReduced();
  const mat = useRef<THREE.ShaderMaterial>(null);
  const positions = useMemo(() => layoutStars(stars), [stars]);

  const { pointGeo, lineGeo } = useMemo(() => {
    const p = new Float32Array(stars.length * 3);
    const seed = new Float32Array(stars.length);
    positions.forEach((v, i) => {
      p.set([v.x, v.y, v.z], i * 3);
      seed[i] = (i * 0.618) % 1;
    });
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(p, 3));
    pg.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    pg.setAttribute("aSel", new THREE.BufferAttribute(new Float32Array(stars.length), 1));
    // connect each star to its nearest earlier star in the same constellation (a light spanning tree)
    const seg: number[] = [];
    stars.forEach((s, i) => {
      let best = -1;
      let bd = Infinity;
      for (let j = 0; j < i; j++) {
        if (stars[j]!.cluster !== s.cluster) continue;
        const d = positions[i]!.distanceToSquared(positions[j]!);
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      if (best >= 0) seg.push(...positions[i]!.toArray(), ...positions[best]!.toArray());
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(seg), 3));
    return { pointGeo: pg, lineGeo: lg };
  }, [stars, positions]);

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uPixel: { value: 1 }, uColor: { value: new THREE.Color(color) }, uFade: { value: 0 } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const lineMat = useMemo(
    () => new THREE.LineBasicMaterial({ color: new THREE.Color("#c9977e"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    [],
  );

  useFrame(({ clock, gl }, dt) => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime!.value = clock.elapsedTime;
    u.uPixel!.value = gl.getPixelRatio();
    u.uFade!.value += ((visible ? 1 : 0) - u.uFade!.value) * ease(reduced, dt, 1.5);
    lineMat.opacity = u.uFade!.value * 0.22;
    if (group.current) {
      group.current.visible = u.uFade!.value > 0.01;
      group.current.rotation.y = Math.sin(clock.elapsedTime * 0.05) * 0.06;
    }
    const sel = pointGeo.getAttribute("aSel") as THREE.BufferAttribute;
    let dirty = false;
    stars.forEach((s, i) => {
      const v = s.key === selected ? 1 : 0;
      if (sel.getX(i) !== v) {
        sel.setX(i, v);
        dirty = true;
      }
    });
    if (dirty) sel.needsUpdate = true;
  });

  const hit = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.instanceId === undefined) return;
    e.stopPropagation();
    onSelect?.(stars[e.instanceId]!.key);
  };

  const hitMesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ visible: false }), stars.length);
    const o = new THREE.Object3D();
    positions.forEach((p, i) => {
      o.position.copy(p);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    return m;
  }, [positions, stars.length]);

  return (
    <group ref={group}>
      <lineSegments geometry={lineGeo} material={lineMat} />
      <points geometry={pointGeo} frustumCulled={false}>
        <shaderMaterial
          ref={mat}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={uniforms}
          vertexShader={/* glsl */ `
            uniform float uTime; uniform float uPixel; uniform float uFade;
            attribute float aSeed; attribute float aSel;
            varying float vAlpha;
            void main() {
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + aSeed) + aSeed * 30.0);
              gl_PointSize = (9.0 + aSel * 16.0 + tw * 4.0) * uPixel * (5.0 / max(1.0, -mv.z));
              vAlpha = (0.55 + 0.45 * tw + aSel) * uFade;
              gl_Position = projectionMatrix * mv;
            }
          `}
          fragmentShader={POINT_FRAG}
        />
      </points>
      {interactive && <primitive object={hitMesh} onClick={hit} />}
    </group>
  );
}
