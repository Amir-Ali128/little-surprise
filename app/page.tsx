import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gift } from "@/content/gift.config";
import { Experience } from "@/components/experience/Experience";
import type { StarSpec } from "@/components/three/Constellation";
import { allKeys } from "@/lib/content/messages";

export const dynamic = "force-dynamic";

/** Constellations = semantic clusters of the existing messages (ml/recommend/build_tfidf.py). */
function loadStars(): StarSpec[] {
  let assign: Record<string, number> = {};
  try {
    assign = JSON.parse(readFileSync(join(process.cwd(), "public/models/recommend/clusters.json"), "utf8")).assign;
  } catch {
    assign = {};
  }
  return allKeys(gift.messages).map((key, i) => ({ key, cluster: assign[key] ?? i % 6 }));
}

/** Protected by middleware: rendered only for an authenticated session. */
export default function Page() {
  return <Experience content={gift} stars={loadStars()} />;
}
