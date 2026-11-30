/** Adaptive quality tiers. Decided once on the client from cheap, non-identifying signals. */
export type Quality = "low" | "mid" | "high";

export interface QualityBudget {
  quality: Quality;
  dpr: [number, number];
  stars: number;
  wingParticles: number;
  dust: number;
  roses: number;
  butterflies: number;
  petals: number;
}

export const BUDGETS: Record<Quality, QualityBudget> = {
  low: { quality: "low", dpr: [1, 1.25], stars: 450, wingParticles: 2600, dust: 120, roses: 11, butterflies: 3, petals: 40 },
  mid: { quality: "mid", dpr: [1, 1.6], stars: 1000, wingParticles: 5200, dust: 260, roses: 19, butterflies: 5, petals: 80 },
  high: { quality: "high", dpr: [1, 2], stars: 1700, wingParticles: 9000, dust: 420, roses: 27, butterflies: 7, petals: 130 },
};

export function detectQuality(): Quality {
  if (typeof window === "undefined") return "mid";
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const small = Math.min(window.innerWidth, window.innerHeight) < 500;
  const saveData = (nav as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  if (saveData || cores <= 4 || mem <= 3) return "low";
  if (small || cores <= 6 || mem <= 4) return "mid";
  return "high";
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
