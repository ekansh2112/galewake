// Every sound is made on the spot, so there is nothing to download.
type Shape = "sine" | "triangle" | "square" | "sawtooth";

let ctx: AudioContext | null = null;
export const sound = {
  on: true,
  /** Browsers only allow sound after a tap. */
  start(): void {
    try {
      ctx ??= new AudioContext();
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
    o.connect(g).connect(ctx.destination);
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
    source.connect(filter).connect(g).connect(ctx.destination);
    source.start();
  },
  chord(notes: readonly number[], volume = 0.06): void {
    notes.forEach((n, i) => this.tone(n, 0.5, "triangle", volume, n, i * 0.09));
  },
};
