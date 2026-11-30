"use client";
import { BEATS_PER_BAR, BPM, compose, midiToHz, type NoteEvent } from "./composer";

/**
 * Web Audio engine: synthesised piano (additive partials + hammer transient), a generated
 * stereo reverb, and optional soft effects. Starts only after an explicit user gesture.
 */
export class MidnightAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private fxBus!: GainNode;
  private reverb!: ConvolverNode;
  private timer: number | null = null;
  private notes: NoteEvent[] = [];
  private cursor = 0;
  private startAt = 0;
  private loopBeats = 0;
  private loopIndex = 0;
  musicOn = false;
  fxOn = false;
  brightness = 0.5;

  get supported() {
    return typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (!this.supported) return null;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor({ latencyHint: "playback" });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(ctx, 4.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    this.musicBus.connect(this.master);
    this.musicBus.connect(this.reverb);
    this.fxBus = ctx.createGain();
    this.fxBus.gain.value = 0.5;
    this.fxBus.connect(this.master);
    this.fxBus.connect(this.reverb);
    document.addEventListener("visibilitychange", this.onVisibility);
    return ctx;
  }

  private onVisibility = () => {
    if (!this.ctx) return;
    if (document.hidden) void this.ctx.suspend();
    else if (this.musicOn || this.fxOn) void this.ctx.resume();
  };

  private impulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    let s = 99;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = rnd() * Math.pow(1 - t, 3.2) * (i < 200 ? i / 200 : 1);
      }
    }
    return buf;
  }

  private piano(midi: number, when: number, velocity: number, seconds: number) {
    const ctx = this.ctx!;
    const f = midiToHz(midi);
    const out = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(9000, 1800 + f * 4 * velocity), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 1.5), when + Math.min(4, seconds + 1));
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.6, Math.min(0.6, (midi - 60) / 30));
    out.connect(lp).connect(pan).connect(this.musicBus);
    const decay = Math.min(6, 2.2 + (72 - midi) * 0.05 + seconds * 0.4);
    const partials: [number, number][] = [
      [1, 1],
      [2.002, 0.42],
      [3.006, 0.18],
      [4.013, 0.09],
      [5.03, 0.04],
    ];
    const peak = 0.16 * velocity;
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(peak, when + 0.008);
    out.gain.exponentialRampToValueAtTime(peak * 0.35, when + 0.35);
    out.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    for (const [ratio, amp] of partials) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(out);
      o.start(when);
      o.stop(when + decay + 0.05);
    }
  }

  private schedule = () => {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn) return;
    const spb = 60 / BPM;
    const horizon = ctx.currentTime + 0.4;
    for (;;) {
      if (this.cursor >= this.notes.length) {
        this.cursor = 0;
        this.loopIndex += 1;
        this.notes = compose(16, 7 + this.loopIndex, this.brightness);
      }
      const n = this.notes[this.cursor]!;
      const when = this.startAt + (this.loopIndex * this.loopBeats + n.beat) * spb;
      if (when > horizon) break;
      if (when > ctx.currentTime - 0.05) this.piano(n.midi, Math.max(when, ctx.currentTime + 0.01), n.velocity, n.length * spb);
      this.cursor += 1;
    }
  };

  async setMusic(on: boolean) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.musicOn = on;
    if (on) {
      await ctx.resume();
      this.notes = compose(16, 7, this.brightness);
      this.loopBeats = 16 * BEATS_PER_BAR;
      this.loopIndex = 0;
      this.cursor = 0;
      this.startAt = ctx.currentTime + 0.15;
      this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
      this.musicBus.gain.setTargetAtTime(0.8, ctx.currentTime, 1.2);
      if (this.timer === null) this.timer = window.setInterval(this.schedule, 100);
    } else {
      this.musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      if (this.timer !== null) window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  async setFx(on: boolean) {
    const ctx = this.ensure();
    this.fxOn = on;
    if (ctx && on) await ctx.resume();
  }

  setBrightness(b: number) {
    this.brightness = Math.max(0, Math.min(1, b));
  }

  /** Soft glass chime (scene transitions). */
  chime(pitch = 81) {
    if (!this.fxOn || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    [1, 2.76, 5.4].forEach((r, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = midiToHz(pitch) * r;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05 / (i + 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 / (i + 1));
      o.connect(g).connect(this.fxBus);
      o.start(t);
      o.stop(t + 2.5);
    });
  }

  /** Wax seal crack: short filtered noise + low thump. */
  seal() {
    if (!this.fxOn || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const len = Math.floor(ctx.sampleRate * 0.12);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2200;
    const g = ctx.createGain();
    g.gain.value = 0.35;
    src.connect(bp).connect(g).connect(this.fxBus);
    src.start(t);
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.2);
    og.gain.setValueAtTime(0.2, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(og).connect(this.fxBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  dispose() {
    if (this.timer !== null) window.clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
  }
}
