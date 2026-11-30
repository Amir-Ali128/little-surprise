import type { AtmosphereId } from "@/lib/content/types";

/** Visual parameters only — atmospheres never change any text. */
export interface Atmosphere {
  id: AtmosphereId;
  accent: string;
  accentGlow: string;
  fog: string;
  light: string;
  rim: string;
  starBrightness: number;
  particleEnergy: number;
}

export const ATMOSPHERES: Record<AtmosphereId, Atmosphere> = {
  obsidian: { id: "obsidian", accent: "#e7c3b1", accentGlow: "rgba(201,151,126,0.16)", fog: "#07070a", light: "#f0c7b4", rim: "#c9977e", starBrightness: 0.85, particleEnergy: 0.8 },
  roseGarden: { id: "roseGarden", accent: "#f0c2b4", accentGlow: "rgba(214,140,120,0.22)", fog: "#0b0708", light: "#ffcfbe", rim: "#d9917a", starBrightness: 0.7, particleEnergy: 1 },
  constellation: { id: "constellation", accent: "#e9d6cc", accentGlow: "rgba(190,170,200,0.16)", fog: "#05060a", light: "#e5dcff", rim: "#bfa8b8", starBrightness: 1.2, particleEnergy: 0.9 },
  carbon: { id: "carbon", accent: "#e7c3b1", accentGlow: "rgba(201,151,126,0.12)", fog: "#09090b", light: "#ffe1d2", rim: "#b98a74", starBrightness: 0.6, particleEnergy: 0.7 },
  dawn: { id: "dawn", accent: "#f6e7da", accentGlow: "rgba(243,230,215,0.2)", fog: "#0c0a0a", light: "#fff2e6", rim: "#e8cbb6", starBrightness: 0.55, particleEnergy: 0.6 },
};

/** Default atmosphere per story beat (scene index -1 = intro phases). */
export function sceneAtmosphere(scene: number): AtmosphereId {
  return (["obsidian", "roseGarden", "constellation", "carbon", "constellation", "obsidian"] as const)[scene] ?? "obsidian";
}
