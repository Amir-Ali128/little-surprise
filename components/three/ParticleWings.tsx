"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ease, useReduced } from "./motion";

/**
 * Angel wings made of thousands of glowing particles. Particles start as a scattered
 * cloud and gather into the wing shape (uGather 0 -> 1), then breathe and flap slowly.
 * A particle halo floats above.
 */
export function ParticleWings({
  count,
  gather,
  energy,
  color,
  position = [0, 0, 0],
  scale = 1,
}: {
  count: number;
  gather: number;
  energy: number;
  color: string;
  position?: [number, number, number];
  scale?: number;
}) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const reduced = useReduced();
  const geo = useMemo(() => {
    const target = new Float32Array(count * 3);
    const start = new Float32Array(count * 3);
    const tone = new Float32Array(count);
    const seed = new Float32Array(count);
    let s = 4242;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const haloCount = Math.floor(count * 0.08);
    for (let i = 0; i < count; i++) {
      let x: number, y: number, z: number, t: number;
      if (i < haloCount) {
        const a = rnd() * Math.PI * 2;
        const r = 0.52 + (rnd() - 0.5) * 0.05;
        x = Math.cos(a) * r;
        y = 1.62 + Math.sin(a) * r * 0.22;
        z = Math.sin(a) * 0.12;
        t = 1.2;
      } else {
        const side = rnd() < 0.5 ? -1 : 1;
        const u = Math.pow(rnd(), 0.8); // span
        // feather lines: snap v toward feather striations for a plumed texture
        const feathers = 11;
        const fi = Math.floor(rnd() * feathers);
        const v = Math.min(1, (fi + Math.pow(rnd(), 2.2)) / feathers);
        const lx = 0.18 + u * 2.7;
        const ly = 0.35 + Math.sin(u * Math.PI * 0.85) * 1.05 + u * 0.35;
        const chord = (1.75 * Math.pow(1 - u, 0.55) + 0.25) * (1 + 0.1 * Math.sin(u * Math.PI * 9));
        const sweep = v * v * 0.55 * (1 - u * 0.5);
        x = side * (lx - sweep * 0.35 + (rnd() - 0.5) * 0.03);
        y = ly - v * chord + (rnd() - 0.5) * 0.03;
        z = -0.12 * u - v * 0.18 + (rnd() - 0.5) * 0.06;
        t = u * 0.9 + v * 0.4;
      }
      target.set([x, y, z], i * 3);
      const r = 3 + rnd() * 5;
      const a = rnd() * Math.PI * 2;
      const b = Math.acos(rnd() * 2 - 1);
      start.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a) - 2], i * 3);
      tone[i] = t;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(target, 3));
    g.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
    g.setAttribute("aTone", new THREE.BufferAttribute(tone, 1));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uGather: { value: 0 },
      uEnergy: { value: energy },
      uPixel: { value: 1 },
      uColor: { value: new THREE.Color(color) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame(({ clock, gl }, dt) => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uTime!.value = clock.elapsedTime;
    u.uGather!.value += (gather - u.uGather!.value) * ease(reduced, dt, 0.9);
    u.uEnergy!.value += (energy - u.uEnergy!.value) * 0.05;
    u.uPixel!.value = gl.getPixelRatio();
    (u.uColor!.value as THREE.Color).lerp(new THREE.Color(color), 0.04);
  });

  return (
    <points geometry={geo} position={position} scale={scale} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={/* glsl */ `
          uniform float uTime; uniform float uGather; uniform float uEnergy; uniform float uPixel;
          attribute vec3 aStart; attribute float aTone; attribute float aSeed;
          varying float vAlpha; varying float vTone;
          void main() {
            float delay = aSeed * 0.35;
            float g = smoothstep(delay, delay + 0.65, uGather);
            vec3 p = position;
            // slow flap around the shoulder axis
            float ax = abs(p.x);
            if (aTone < 1.1) {
              float flap = sin(uTime * 0.9) * 0.16 * uEnergy + 0.1;
              float ang = flap * ax / 2.8;
              p.z += -sin(ang) * ax * 1.2;
              p.y += sin(uTime * 0.9 - 0.6) * 0.05 * ax;
            } else {
              p.y += sin(uTime * 1.3) * 0.03;
            }
            // shimmer
            p += 0.015 * vec3(sin(uTime * 2.0 + aSeed * 40.0), cos(uTime * 1.7 + aSeed * 30.0), 0.0) * uEnergy;
            vec3 swirl = aStart + vec3(sin(uTime * 0.3 + aSeed * 9.0), cos(uTime * 0.25 + aSeed * 7.0), 0.0) * 0.4;
            vec3 pos = mix(swirl, p, g);
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float tw = 0.6 + 0.4 * sin(uTime * 3.0 + aSeed * 60.0);
            gl_PointSize = (aTone > 1.1 ? 5.0 : 3.6 + 2.6 * (1.0 - aTone)) * uPixel * (0.75 + 0.25 * tw) * (5.5 / max(1.0, -mv.z));
            vAlpha = mix(0.25, 0.85, g) * tw;
            vTone = aTone;
            gl_Position = projectionMatrix * mv;
          }
        `}
        fragmentShader={/* glsl */ `
          uniform vec3 uColor;
          varying float vAlpha; varying float vTone;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = pow(smoothstep(0.5, 0.0, d), 1.6) * vAlpha;
            if (a < 0.004) discard;
            vec3 ivory = vec3(0.97, 0.93, 0.89);
            vec3 col = mix(ivory, uColor, clamp(vTone, 0.0, 1.0));
            if (vTone > 1.1) col = vec3(1.0, 0.86, 0.74);
            gl_FragColor = vec4(col, a);
          }
        `}
      />
    </points>
  );
}
