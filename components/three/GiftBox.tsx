"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ease, useReduced } from "./motion";
import { carbonTexture, obsidianMaterial, roseGoldMaterial } from "./materials";

/** Black lacquered gift box with rose-gold ribbon, bow and edge trims. Tap opens the lid. */
export function GiftBox({
  open,
  onOpen,
  interactive = true,
  position = [0, -0.4, 0],
  scale = 1,
}: {
  open: boolean;
  onOpen?: () => void;
  interactive?: boolean;
  position?: [number, number, number];
  scale?: number;
}) {
  const group = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  const reduced = useReduced();

  const mats = useMemo(() => {
    const black = obsidianMaterial();
    const carbon = new THREE.MeshPhysicalMaterial({
      map: carbonTexture(256, 8),
      color: new THREE.Color("#9a9ca3"),
      metalness: 0.35,
      roughness: 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
    (carbon.map as THREE.Texture).repeat.set(2, 2);
    const gold = roseGoldMaterial();
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd9c6"), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    return { black, carbon, gold, glow };
  }, []);

  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uOpacity; uniform float uTime; varying vec2 vUv;
          void main(){
            float edge = 0.55;
            float fall = pow(1.0 - vUv.y, 1.4);
            float rays = 0.75 + 0.25 * sin(vUv.x * 40.0 + uTime * 0.8);
            gl_FragColor = vec4(vec3(1.0, 0.84, 0.74), edge * fall * rays * uOpacity * 0.55);
          }`,
      }),
    [],
  );

  useFrame(({ clock, pointer }, dt) => {
    const t = clock.elapsedTime;
    if (group.current) {
      const targetY = open ? 0.35 : t * 0.18 + pointer.x * 0.35;
      group.current.rotation.y += (targetY - group.current.rotation.y) * Math.min(1, dt * (open ? 1.2 : 2));
      group.current.rotation.x += ((open ? 0.32 : 0.22 - pointer.y * 0.12) - group.current.rotation.x) * Math.min(1, dt * 2);
      group.current.position.y = position[1] + Math.sin(t * 0.8) * 0.05;
      const s = scale * (hover && !open ? 1.04 : 1);
      group.current.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, dt * 6));
    }
    if (lid.current) {
      const ly = open ? 1.55 : 0;
      lid.current.position.y += (ly + 0.62 - lid.current.position.y) * ease(reduced, dt, 1.6);
      lid.current.rotation.z += ((open ? -0.55 : 0) - lid.current.rotation.z) * ease(reduced, dt, 1.4);
      lid.current.position.x += ((open ? 0.9 : 0) - lid.current.position.x) * ease(reduced, dt, 1.4);
    }
    const target = open ? 1 : 0;
    beamMat.uniforms.uOpacity!.value += (target - beamMat.uniforms.uOpacity!.value) * ease(reduced, dt, 1.2);
    beamMat.uniforms.uTime!.value = t;
    mats.glow.opacity += (target * 0.85 - mats.glow.opacity) * ease(reduced, dt, 1.5);
    if (beam.current) beam.current.rotation.y = t * 0.15;
  });

  const W = 1.5;
  const H = 1.05;
  return (
    <group
      ref={group}
      position={position}
      onClick={interactive && !open ? (e) => (e.stopPropagation(), onOpen?.()) : undefined}
      onPointerOver={interactive ? () => setHover(true) : undefined}
      onPointerOut={interactive ? () => setHover(false) : undefined}
    >
      {/* base: carbon walls + black lacquer core */}
      <mesh material={mats.carbon} position={[0, 0, 0]} castShadow>
        <boxGeometry args={[W, H, W]} />
      </mesh>
      {/* inner glow plane (visible once open) */}
      <mesh material={mats.glow} position={[0, H / 2 + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W * 0.96, W * 0.96]} />
      </mesh>
      {/* ribbons on the base */}
      <mesh material={mats.gold} position={[0, 0, 0]}>
        <boxGeometry args={[0.2, H + 0.01, W + 0.012]} />
      </mesh>
      <mesh material={mats.gold} position={[0, 0, 0]}>
        <boxGeometry args={[W + 0.012, H + 0.01, 0.2]} />
      </mesh>
      {/* rose-gold bottom trim */}
      <mesh material={mats.gold} position={[0, -H / 2 + 0.02, 0]}>
        <boxGeometry args={[W + 0.03, 0.04, W + 0.03]} />
      </mesh>

      {/* lid */}
      <group ref={lid} position={[0, 0.62, 0]}>
        <mesh material={mats.black}>
          <boxGeometry args={[W + 0.1, 0.26, W + 0.1]} />
        </mesh>
        <mesh material={mats.gold} position={[0, -0.12, 0]}>
          <boxGeometry args={[W + 0.13, 0.03, W + 0.13]} />
        </mesh>
        <mesh material={mats.gold}>
          <boxGeometry args={[0.2, 0.27, W + 0.112]} />
        </mesh>
        <mesh material={mats.gold}>
          <boxGeometry args={[W + 0.112, 0.27, 0.2]} />
        </mesh>
        {/* bow */}
        <group position={[0, 0.2, 0]}>
          <mesh material={mats.gold} rotation={[Math.PI / 2, 0, 0.5]} position={[-0.22, 0.04, 0]} scale={[1.25, 0.7, 1]}>
            <torusGeometry args={[0.2, 0.05, 16, 48]} />
          </mesh>
          <mesh material={mats.gold} rotation={[Math.PI / 2, 0, -0.5]} position={[0.22, 0.04, 0]} scale={[1.25, 0.7, 1]}>
            <torusGeometry args={[0.2, 0.05, 16, 48]} />
          </mesh>
          <mesh material={mats.gold}>
            <sphereGeometry args={[0.09, 24, 24]} />
          </mesh>
        </group>
      </group>

      {/* volumetric light shaft rising from the opened box */}
      <mesh ref={beam} material={beamMat} position={[0, H / 2 + 1.6, 0]}>
        <cylinderGeometry args={[1.5, 0.62, 3.2, 48, 1, true]} />
      </mesh>
    </group>
  );
}
