"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { POINT_FRAG } from "./materials";

/** Deep starfield + drifting dust. Size/alpha scale with depth for a depth-of-field feel. */
export function Starfield({ count, brightness, color, dust }: { count: number; brightness: number; color: string; dust: number }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const geo = useMemo(() => {
    const total = count + dust;
    const pos = new Float32Array(total * 3);
    const seed = new Float32Array(total);
    const size = new Float32Array(total);
    let s = 1337;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < total; i++) {
      const isDust = i >= count;
      if (isDust) {
        pos.set([(rnd() - 0.5) * 14, (rnd() - 0.5) * 9, rnd() * 6 - 3], i * 3);
        size[i] = 10 + rnd() * 26;
      } else {
        const r = 18 + rnd() * 30;
        const th = rnd() * Math.PI * 2;
        const ph = Math.acos(rnd() * 1.6 - 0.6);
        pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.8 + 4, -Math.abs(r * Math.sin(ph) * Math.sin(th)) - 6], i * 3);
        size[i] = 1.2 + Math.pow(rnd(), 3) * 4.5;
      }
      seed[i] = rnd() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    return g;
  }, [count, dust]);

  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uBright: { value: brightness }, uColor: { value: new THREE.Color(color) }, uPixel: { value: 1 } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useFrame(({ clock, gl }) => {
    if (!mat.current) return;
    const u = mat.current.uniforms;
    u.uTime!.value = clock.elapsedTime;
    u.uBright!.value += (brightness - u.uBright!.value) * 0.03;
    (u.uColor!.value as THREE.Color).lerp(new THREE.Color(color), 0.03);
    u.uPixel!.value = gl.getPixelRatio();
  });

  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={/* glsl */ `
          uniform float uTime; uniform float uBright; uniform float uPixel;
          attribute float aSeed; attribute float aSize;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            bool dust = aSize > 9.0;
            if (dust) {
              p.x += sin(uTime * 0.05 + aSeed) * 0.6;
              p.y += mod(uTime * 0.04 + aSeed, 9.0) - 4.5 - position.y * 0.0;
            }
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float depth = -mv.z;
            float tw = 0.55 + 0.45 * sin(uTime * (0.6 + fract(aSeed) * 1.8) + aSeed * 6.0);
            if (dust) {
              // out-of-focus foreground motes: big, faint, soft
              float focus = clamp(abs(depth - 6.0) / 4.0, 0.0, 1.0);
              gl_PointSize = aSize * (0.6 + focus) * uPixel;
              vAlpha = 0.05 * (1.0 - focus * 0.6) * uBright;
            } else {
              gl_PointSize = aSize * uPixel * (0.8 + 0.4 * tw);
              vAlpha = (0.25 + 0.75 * tw) * 0.9 * uBright;
            }
            gl_Position = projectionMatrix * mv;
          }
        `}
        fragmentShader={POINT_FRAG}
      />
    </points>
  );
}
