/**
 * "Midnight Angel" — an original ambient piano nocturne, composed algorithmically.
 * Pure and deterministic (seeded), so it is unit-testable and identical on every device.
 *
 * Harmony: D minor, i – VI – iv – V(sus4→7) in 3/4 at 64 bpm, left hand in broken
 * open voicings; the right hand sings a sparse, stepwise melody over chord tones.
 */
export interface NoteEvent {
  /** start time in beats */
  beat: number;
  midi: number;
  /** 0..1 */
  velocity: number;
  /** duration in beats (sustain) */
  length: number;
  hand: "left" | "right";
}

export const BPM = 64;
export const BEATS_PER_BAR = 3;

// Chord tones as MIDI numbers (left-hand voicings + right-hand tone pool)
const PROGRESSION: { bass: number[]; tones: number[] }[] = [
  { bass: [38, 45, 52, 53], tones: [62, 64, 65, 69, 72, 74] }, // Dm(add9)
  { bass: [34, 41, 50, 57], tones: [62, 65, 69, 70, 72, 74] }, // Bbmaj7
  { bass: [31, 38, 46, 53], tones: [62, 65, 67, 70, 72, 74] }, // Gm7(add9)
  { bass: [33, 40, 50, 55], tones: [61, 62, 64, 67, 69, 73] }, // A7sus4 -> A7
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Compose `bars` bars. `brightness` (0..1) lifts the melody register and density. */
export function compose(bars: number, seed = 7, brightness = 0.5): NoteEvent[] {
  const rnd = mulberry32(seed);
  const notes: NoteEvent[] = [];
  let prev = 69;
  for (let bar = 0; bar < bars; bar++) {
    const chord = PROGRESSION[bar % PROGRESSION.length]!;
    const b0 = bar * BEATS_PER_BAR;
    // left hand: low root, then a rising broken figure across the bar
    notes.push({ beat: b0, midi: chord.bass[0]!, velocity: 0.42, length: 3, hand: "left" });
    const figure = [chord.bass[1]!, chord.bass[2]!, chord.bass[3]!, chord.bass[2]!];
    figure.forEach((m, i) => notes.push({ beat: b0 + 0.75 * (i + 1) - 0.25, midi: m, velocity: 0.22 + 0.04 * (i % 2), length: 1.6, hand: "left" }));
    // right hand: phrase-aware sparse melody (rests at phrase ends)
    const phraseEnd = bar % 4 === 3;
    const density = 0.35 + brightness * 0.4;
    const slots = phraseEnd ? [0] : [0, 1, 2];
    for (const slot of slots) {
      if (slot > 0 && rnd() > density) continue;
      const pool = chord.tones.map((t) => t + (brightness > 0.7 ? 12 : 0));
      // prefer stepwise motion toward a nearby chord tone
      pool.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev));
      const pick = pool[Math.min(pool.length - 1, Math.floor(Math.pow(rnd(), 1.8) * 3))]!;
      prev = pick;
      const length = phraseEnd ? 3 : slot === 2 ? 1 : 1 + Math.round(rnd());
      notes.push({ beat: b0 + slot, midi: pick, velocity: 0.34 + rnd() * 0.16, length, hand: "right" });
    }
    // bar 4 of each phrase: resolve sus4 -> major third (C# = 61/73)
    if (bar % 4 === 3) notes.push({ beat: b0 + 1.5, midi: 61 + (brightness > 0.7 ? 12 : 0), velocity: 0.26, length: 1.5, hand: "right" });
  }
  return notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
}

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
