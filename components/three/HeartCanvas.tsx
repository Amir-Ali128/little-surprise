"use client";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CarbonHeart } from "./CarbonHeart";

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Small standalone canvas for the hidden carbon heart card. */
export default function HeartCanvas({ reduced }: { reduced: boolean }) {
  return (
    <Canvas dpr={[1, 2]} frameloop={reduced ? "demand" : "always"} camera={{ position: [0, 0, 3.4], fov: 40 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.2} />
      <directionalLight position={[2, 3, 3]} intensity={1.4} color="#ffe3d4" />
      <pointLight position={[-2, -1, 2]} intensity={6} color="#c9977e" />
      <Env />
      <CarbonHeart scale={0.95} spin={!reduced} />
    </Canvas>
  );
}
