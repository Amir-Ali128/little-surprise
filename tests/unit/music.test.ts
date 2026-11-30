import { describe, expect, it } from "vitest";
import { BEATS_PER_BAR, compose } from "@/lib/audio/composer";

describe("original nocturne composer", () => {
  it("is deterministic for a seed", () => {
    expect(compose(8, 7)).toEqual(compose(8, 7));
    expect(compose(8, 7)).not.toEqual(compose(8, 8));
  });
  it("stays in D minor (plus the leading tone C#) and within piano range", () => {
    const dMinor = new Set([2, 4, 5, 7, 9, 10, 0, 1]); // D E F G A Bb C + C#
    for (const n of compose(32, 3, 0.9)) {
      expect(dMinor.has(n.midi % 12)).toBe(true);
      expect(n.midi).toBeGreaterThanOrEqual(21);
      expect(n.midi).toBeLessThanOrEqual(108);
      expect(n.velocity).toBeGreaterThan(0);
      expect(n.velocity).toBeLessThanOrEqual(1);
    }
  });
  it("keeps every note inside its bar grid and sorted", () => {
    const notes = compose(16, 1);
    notes.forEach((n, i) => {
      expect(n.beat).toBeGreaterThanOrEqual(0);
      expect(n.beat).toBeLessThan(16 * BEATS_PER_BAR);
      if (i) expect(n.beat).toBeGreaterThanOrEqual(notes[i - 1]!.beat);
    });
  });
});
