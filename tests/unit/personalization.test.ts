import { describe, expect, it } from "vitest";
import { messageByKey } from "@/lib/content/messages";
import messages from "@/data/messages.json";
import { recommendAtmosphere, resolveAtmosphere } from "@/lib/personalization/recommend";
import { searchIndex } from "@/lib/ml/semantic";

describe("atmosphere recommendation (deterministic baseline)", () => {
  it("returns null without explicit preferences (nothing inferred)", () => expect(recommendAtmosphere({})).toBeNull());
  it("maps explicit motifs to matching atmospheres", () => {
    expect(recommendAtmosphere({ motif: "roses" })!.id).toBe("roseGarden");
    expect(recommendAtmosphere({ motif: "stars", feel: "dreamy" })!.id).toBe("constellation");
    expect(recommendAtmosphere({ motif: "carbon" })!.id).toBe("carbon");
    expect(recommendAtmosphere({ light: "bright", feel: "calm" })!.id).toBe("dawn");
  });
  it("is deterministic", () => {
    expect(recommendAtmosphere({ light: "dim" })).toEqual(recommendAtmosphere({ light: "dim" }));
  });
  it("manual choice always wins, AI is lowest priority", () => {
    expect(resolveAtmosphere({ manual: "carbon", preference: "dawn", ai: "roseGarden", sceneDefault: "obsidian" })).toEqual({ id: "carbon", source: "manual" });
    expect(resolveAtmosphere({ manual: null, preference: "dawn", ai: "roseGarden", sceneDefault: "obsidian" }).source).toBe("preference");
    expect(resolveAtmosphere({ manual: null, preference: null, ai: "roseGarden", sceneDefault: "obsidian" }).source).toBe("ai");
    expect(resolveAtmosphere({ manual: null, preference: null, ai: null, sceneDefault: "obsidian" }).source).toBe("scene");
  });
});

describe("message lookup & semantic index", () => {
  it("resolves keys to original texts", () => {
    expect(messageByKey(messages, "tr:1")!.text).toBe(messages.turkish[0]!.text);
    expect(messageByKey(messages, "fa:1")!.meaning).toBe(messages.farsi[0]!.meaning);
    expect(messageByKey(messages, "xx:1")).toBeNull();
  });
  it("keeps the best score per message key", () => {
    const index = {
      keys: ["a", "b"],
      rows: [
        { key: "a", vec: new Float32Array([1, 0]) },
        { key: "b", vec: new Float32Array([0.6, 0.8]) },
        { key: "b", vec: new Float32Array([0, 1]) },
      ],
    };
    const r = searchIndex(index, new Float32Array([0, 1]), 2);
    expect(r[0]).toEqual({ key: "b", score: 1 });
    expect(r).toHaveLength(2);
  });
});
