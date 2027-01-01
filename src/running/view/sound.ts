// Every sound and every note is made on the spot, so there is nothing to download.
import type { SeaId } from "../core/sea.ts";

type Shape = "sine" | "triangle" | "square" | "sawtooth";

// ---------- Music ----------
// A slow score that writes itself: two or three long notes over a drone, in a different mode
// for each sea. At sea a low pulse comes in when you go dark, and quickens when you're chased.
type Place = "port" | "chart" | "sea";
const SCALES: Record<SeaId, { root: number; notes: readonly number[] }> = {
  strait: { root: 110, notes: [0, 3, 5, 7, 10, 12, 15] },
  shallows: { root: 123.5, notes: [0, 2, 5, 7, 9, 12, 14] },
  ice: { root: 98, notes: [0, 2, 3, 7, 8, 12, 14] },
  ring: { root: 92.5, notes: [0, 1, 5, 7, 8, 12, 13] },
};
const BEAT = 0.62;
let score: { sea: SeaId; place: Place } | null = null;
let out: GainNode | null = null;
/** Everything goes through here: loud enough for a phone speaker, and held back before it distorts. */
let master: GainNode | null = null;
const LOUD = 2.6;
const MUSIC = 0.95;
let nextBeat = 0;
let beat = 0;
let melody = 3;

let ctx: AudioContext | null = null;
export const sound = {
  on: ((): boolean => {
    try {
      return localStorage.getItem("running-dark.sound") !== "off";
    } catch {
      return true;
    }
  })(),
  /** 0 calm, 0.5 dark, 1 chased. */
  tension: 0,
  music(sea: SeaId, place: Place): void {
    score = { sea, place };
    if (place !== "sea") this.tension = 0;
  },
  /** Writes the next half second of music. */
  play(): void {
    if (!ctx || !out || !score || ctx.state !== "running") return;
    out.gain.setTargetAtTime(this.on && !document.hidden ? MUSIC : 0, ctx.currentTime, 0.1);
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
    while (nextBeat < ctx.currentTime + 0.5) {
      const { root, notes } = SCALES[score.sea];
      const pitch = (step: number, octave = 1): number => root * octave * 2 ** (notes[step]! / 12);
      const bar = beat % 16;
      const warm = score.place === "port";
      if (bar === 0) {
        const low = [0, 0, 2, 3][Math.floor(beat / 16) % 4]!;
        for (const step of [low, (low + 2) % 7, (low + 4) % 7]) {
          this.note(pitch(step), nextBeat, BEAT * 17, warm ? 0.06 : 0.045, "triangle", 2.5);
          // Phone speakers can't play the deep notes, so the same chord sounds again higher up
          this.note(pitch(step, 4), nextBeat, BEAT * 17, warm ? 0.035 : 0.028, "triangle", 3);
        }
        this.note(pitch(low) / 2, nextBeat, BEAT * 17, 0.1, "sine", 2);
      }
      const chance = warm ? 0.5 : score.place === "chart" ? 0.3 : 0.22;
      if (beat % 2 === 0 && Math.random() < chance) {
        melody = Math.max(0, Math.min(6, melody + Math.floor(Math.random() * 5) - 2));
        this.note(pitch(melody, 4), nextBeat, 1.8, 0.05, "sine", 0.02);
      }
      if (this.tension > 0) {
        this.note(root / 2, nextBeat, 0.22, 0.05 + this.tension * 0.13, "triangle", 0.01);
        this.note(root * 3, nextBeat, 0.16, 0.02 + this.tension * 0.05, "triangle", 0.01);
        if (this.tension === 1) for (const half of [0.25, 0.5, 0.75]) this.note(root * (half === 0.5 ? 1.5 : 1), nextBeat + BEAT * half, 0.12, 0.09, "sawtooth", 0.01);
      }
      beat += 1;
      nextBeat += BEAT;
    }
  },
  note(freq: number, at: number, seconds: number, volume: number, shape: Shape, attack: number): void {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = shape;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(volume, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.05, seconds));
    o.connect(g).connect(out!);
    o.start(at);
    o.stop(at + Math.max(attack + 0.05, seconds) + 0.05);
  },
  /** Browsers only allow sound after a tap. */
  start(): void {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.gain.value = LOUD;
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -12;
        limit.ratio.value = 8;
        limit.attack.value = 0.004;
        limit.release.value = 0.2;
        master.connect(limit).connect(ctx.destination);
        out = ctx.createGain();
        out.gain.value = MUSIC;
        const soft = ctx.createBiquadFilter();
        soft.type = "lowpass";
        soft.frequency.value = 2600;
        // A long echo makes a few notes feel like a wide, empty sea.
        const echo = ctx.createDelay(2);
        const back = ctx.createGain();
        echo.delayTime.value = BEAT * 1.5;
        back.gain.value = 0.42;
        out.connect(soft).connect(master);
        soft.connect(echo).connect(back).connect(echo);
        back.connect(master);
        setInterval(() => this.play(), 200);
      }
      void ctx.resume();
    } catch {
      // No audio here; the game is silent.
    }
  },
  tone(freq: number, seconds = 0.12, shape: Shape = "sine", volume = 0.08, to = freq, delay = 0): void {
    if (!this.on || !ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = shape;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(master!);
    o.start(t);
    o.stop(t + seconds + 0.02);
  },
  noise(seconds = 0.2, volume = 0.06, cutoff = 900): void {
    if (!this.on || !ctx) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    g.gain.value = volume;
    source.connect(filter).connect(g).connect(master!);
    source.start();
  },
  chord(notes: readonly number[], volume = 0.06): void {
    notes.forEach((n, i) => this.tone(n, 0.5, "triangle", volume, n, i * 0.09));
  },
};
