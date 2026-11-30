import type { AtmosphereId } from "@/lib/content/types";

/**
 * Atmosphere recommendation from preferences the visitor explicitly selects.
 *
 * This is a deterministic, transparent baseline. A Random Forest / Logistic Regression
 * was evaluated on paper but NOT trained: there is no real labelled dataset of
 * (preferences -> preferred atmosphere), and inventing one would mean fabricating
 * user behaviour. Nothing here is learned from, or stored about, the visitor.
 */
export interface Preferences {
  light?: "dim" | "soft" | "bright";
  feel?: "calm" | "dreamy" | "lively";
  motif?: "roses" | "stars" | "carbon" | "wings";
}

const SCORES: Record<AtmosphereId, { light: Record<string, number>; feel: Record<string, number>; motif: Record<string, number> }> = {
  obsidian: { light: { dim: 2, soft: 1, bright: 0 }, feel: { calm: 2, dreamy: 1, lively: 0 }, motif: { wings: 3, carbon: 1, roses: 0, stars: 1 } },
  roseGarden: { light: { dim: 1, soft: 2, bright: 1 }, feel: { calm: 0, dreamy: 2, lively: 2 }, motif: { roses: 3, wings: 1, stars: 0, carbon: 0 } },
  constellation: { light: { dim: 2, soft: 1, bright: 0 }, feel: { calm: 1, dreamy: 3, lively: 0 }, motif: { stars: 3, wings: 1, roses: 0, carbon: 0 } },
  carbon: { light: { dim: 1, soft: 1, bright: 1 }, feel: { calm: 1, dreamy: 0, lively: 2 }, motif: { carbon: 3, roses: 0, stars: 0, wings: 0 } },
  dawn: { light: { dim: 0, soft: 1, bright: 3 }, feel: { calm: 2, dreamy: 1, lively: 1 }, motif: { wings: 1, roses: 1, stars: 0, carbon: 0 } },
};

const ORDER: AtmosphereId[] = ["obsidian", "roseGarden", "constellation", "carbon", "dawn"];

export function recommendAtmosphere(p: Preferences): { id: AtmosphereId; scores: Record<AtmosphereId, number> } | null {
  if (!p.light && !p.feel && !p.motif) return null;
  const scores = Object.fromEntries(
    ORDER.map((id) => {
      const s = SCORES[id];
      return [id, (p.light ? s.light[p.light]! : 0) + (p.feel ? s.feel[p.feel]! : 0) + (p.motif ? s.motif[p.motif]! * 1.5 : 0)];
    }),
  ) as Record<AtmosphereId, number>;
  // ties resolve by fixed ORDER (deterministic)
  const id = ORDER.reduce((best, cur) => (scores[cur] > scores[best] ? cur : best), ORDER[0]!);
  return { id, scores };
}

/** Priority: manual choice > preference recommendation > AI suggestion > scene default. */
export function resolveAtmosphere(opts: {
  manual: AtmosphereId | null;
  preference: AtmosphereId | null;
  ai: AtmosphereId | null;
  sceneDefault: AtmosphereId;
}): { id: AtmosphereId; source: "manual" | "preference" | "ai" | "scene" } {
  if (opts.manual) return { id: opts.manual, source: "manual" };
  if (opts.preference) return { id: opts.preference, source: "preference" };
  if (opts.ai) return { id: opts.ai, source: "ai" };
  return { id: opts.sceneDefault, source: "scene" };
}
