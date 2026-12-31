export type MusicTrack = "title" | "sea" | "island" | "boss" | "none";
export type SfxId =
  | "cannon"
  | "splash"
  | "slash"
  | "tempest"
  | "cinder"
  | "tide"
  | "shadow"
  | "hit"
  | "telegraph"
  | "coin"
  | "chest"
  | "bottle"
  | "click"
  | "pop"
  | "victory"
  | "dash";

/** Island background sounds, played now and then on the sound-effects channel. */
export type AmbientId = "wave" | "gull" | "bell" | "crackle" | "rumble" | "chime" | "frog" | "clank";

export const SYNTH_DEFAULTS = {
  musicGain: 0.16,
  sfxGain: 0.22,
  filterType: "lowpass" as const,
  filterHz: 1100,
  attackMs: 45,
  releaseMs: 180,
  leadWave: "triangle" as const,
  bassWave: "sine" as const,
  usesSquareLead: false,
};

const MUSIC_KEY = "galewake.musicMuted";
const SFX_KEY = "galewake.sfxMuted";

export interface NoteEvent {
  t: number;
  n: number;
  d: number;
  ch: "sine" | "tri";
  vol?: number;
}

function midi(n: number): number {
  return 440 * 2 ** ((n - 69) / 12);
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    // Storage may be unavailable in private contexts.
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxFilter: BiquadFilterNode | null = null;
  private musicTimer: number | null = null;
  private track: MusicTrack = "none";
  private step = 0;
  musicMuted = readFlag(MUSIC_KEY);
  sfxMuted = readFlag(SFX_KEY);

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicFilter = this.ctx.createBiquadFilter();
    this.sfxFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = SYNTH_DEFAULTS.filterType;
    this.sfxFilter.type = SYNTH_DEFAULTS.filterType;
    this.musicFilter.frequency.value = SYNTH_DEFAULTS.filterHz;
    this.sfxFilter.frequency.value = SYNTH_DEFAULTS.filterHz + 200;
    this.musicGain.gain.value = this.musicMuted ? 0 : SYNTH_DEFAULTS.musicGain;
    this.sfxGain.gain.value = this.sfxMuted ? 0 : SYNTH_DEFAULTS.sfxGain;
    this.musicGain.connect(this.musicFilter);
    this.musicFilter.connect(this.ctx.destination);
    this.sfxGain.connect(this.sfxFilter);
    this.sfxFilter.connect(this.ctx.destination);
  }

  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    writeFlag(MUSIC_KEY, muted);
    if (this.musicGain) this.musicGain.gain.value = muted ? 0 : SYNTH_DEFAULTS.musicGain;
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    writeFlag(SFX_KEY, muted);
    if (this.sfxGain) this.sfxGain.gain.value = muted ? 0 : SYNTH_DEFAULTS.sfxGain;
  }

  toggleMusic(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  toggleSfx(): boolean {
    this.setSfxMuted(!this.sfxMuted);
    return this.sfxMuted;
  }

  playMusic(track: MusicTrack): void {
    if (this.track === track) return;
    this.track = track;
    this.step = 0;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (track === "none") return;
    const bpm = track === "boss" ? 92 : track === "title" ? 72 : track === "island" ? 76 : 68;
    const interval = (60_000 / bpm) / 2;
    this.musicTimer = window.setInterval(() => this.tickMusic(), interval);
  }

  stopMusic(): void {
    this.playMusic("none");
  }

  sfx(id: SfxId): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    switch (id) {
      case "cannon":
        this.tone(now, 78, 0.28, "sine", 0.28);
        this.tone(now, 118, 0.18, "tri", 0.12);
        break;
      case "splash":
        this.tone(now, 240, 0.16, "sine", 0.1);
        break;
      case "slash":
        this.tone(now, 280, 0.1, "tri", 0.12);
        this.tone(now + 0.04, 360, 0.08, "sine", 0.08);
        break;
      case "tempest":
        this.tone(now, 246, 0.16, "tri", 0.14);
        this.tone(now + 0.08, 330, 0.18, "sine", 0.12);
        break;
      case "cinder":
        this.tone(now, 146, 0.2, "sine", 0.16);
        this.tone(now + 0.06, 196, 0.16, "tri", 0.1);
        break;
      case "tide":
        this.tone(now, 174, 0.22, "sine", 0.16);
        this.tone(now + 0.08, 220, 0.16, "tri", 0.1);
        break;
      case "shadow":
        this.tone(now, 110, 0.24, "sine", 0.14);
        this.tone(now + 0.1, 146, 0.18, "tri", 0.08);
        break;
      case "hit":
        this.tone(now, 130, 0.1, "sine", 0.16);
        break;
      case "telegraph":
        this.tone(now, 392, 0.1, "tri", 0.08);
        break;
      case "coin":
        this.tone(now, 523, 0.1, "sine", 0.12);
        this.tone(now + 0.08, 659, 0.12, "tri", 0.1);
        break;
      case "chest":
        this.tone(now, 392, 0.1, "sine", 0.12);
        this.tone(now + 0.08, 494, 0.1, "tri", 0.12);
        this.tone(now + 0.16, 587, 0.14, "sine", 0.12);
        break;
      case "bottle":
        this.tone(now, 587, 0.1, "sine", 0.1);
        this.tone(now + 0.06, 740, 0.12, "tri", 0.08);
        break;
      case "click":
        this.tone(now, 330, 0.06, "sine", 0.08);
        break;
      case "pop":
        this.tone(now, 660, 0.04, "sine", 0.07);
        this.tone(now + 0.03, 990, 0.05, "tri", 0.05);
        break;
      case "victory":
        this.tone(now, 392, 0.16, "sine", 0.14);
        this.tone(now + 0.14, 494, 0.16, "tri", 0.14);
        this.tone(now + 0.28, 587, 0.22, "sine", 0.14);
        break;
      case "dash":
        this.tone(now, 196, 0.12, "tri", 0.1);
        this.tone(now, 262, 0.1, "sine", 0.08);
        break;
    }
  }

  /** One soft background sound; vol 0..1 scales it (waves are louder near the shore). */
  ambient(id: AmbientId, vol = 1): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const v = Math.max(0, Math.min(1, vol));
    switch (id) {
      case "wave":
        this.noise(now, 2.4, 0.09 * v, 520);
        break;
      case "gull":
        this.tone(now, 880, 0.08, "sine", 0.03 * v);
        this.tone(now + 0.1, 760, 0.12, "sine", 0.025 * v);
        break;
      case "bell":
        this.tone(now, 784, 0.6, "sine", 0.025 * v);
        this.tone(now, 1568, 0.3, "sine", 0.01 * v);
        break;
      case "crackle":
        for (let i = 0; i < 4; i += 1) this.noise(now + i * 0.07 + Math.random() * 0.05, 0.04, 0.05 * v, 2400);
        break;
      case "rumble":
        this.noise(now, 1.6, 0.06 * v, 140);
        break;
      case "chime":
        this.tone(now, 1046, 0.4, "sine", 0.02 * v);
        this.tone(now + 0.12, 1318, 0.4, "sine", 0.018 * v);
        break;
      case "frog":
        this.tone(now, 146, 0.07, "tri", 0.04 * v);
        this.tone(now + 0.12, 138, 0.09, "tri", 0.035 * v);
        break;
      case "clank":
        this.tone(now, 220, 0.05, "tri", 0.035 * v);
        this.tone(now + 0.02, 330, 0.06, "sine", 0.02 * v);
        break;
    }
  }

  private noiseBuffer: AudioBuffer | null = null;

  /** Filtered noise that swells in and out, used for surf, wind and crackle. */
  private noise(when: number, dur: number, vol: number, lowpassHz: number): void {
    if (!this.ctx || !this.sfxGain) return;
    if (!this.noiseBuffer) {
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpassHz;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + dur * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(when, Math.random());
    src.stop(when + dur + 0.05);
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || this.track === "none") return;
    const pattern = PATTERNS[this.track];
    const beat = this.step % pattern.length;
    const events = pattern[beat] ?? [];
    const now = this.ctx.currentTime;
    for (const event of events) {
      this.tone(now, midi(event.n), event.d, event.ch, event.vol ?? 0.12, this.musicGain);
    }
    this.step += 1;
  }

  private tone(
    when: number,
    freq: number,
    dur: number,
    type: "sine" | "tri",
    vol: number,
    dest?: GainNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type === "tri" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq, when);
    const attack = SYNTH_DEFAULTS.attackMs / 1000;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur + SYNTH_DEFAULTS.releaseMs / 1000);
    osc.connect(gain);
    gain.connect(dest ?? this.sfxGain ?? this.ctx.destination);
    osc.start(when);
    osc.stop(when + dur + SYNTH_DEFAULTS.releaseMs / 1000 + 0.02);
  }
}

function bar(notes: Array<[number, number, NoteEvent["ch"], number?]>): NoteEvent[] {
  return notes.map(([n, d, ch, vol], i) => ({
    t: i,
    n,
    d,
    ch,
    ...(vol !== undefined ? { vol } : {}),
  }));
}

export const TITLE: NoteEvent[][] = [
  bar([[57, 0.42, "sine", 0.12], [45, 0.5, "sine", 0.1]]),
  bar([[60, 0.38, "tri", 0.1]]),
  bar([[64, 0.42, "sine", 0.12], [48, 0.5, "sine", 0.1]]),
  bar([[62, 0.38, "tri", 0.1]]),
  bar([[60, 0.42, "sine", 0.12], [45, 0.5, "sine", 0.1]]),
  bar([[57, 0.38, "tri", 0.1]]),
  bar([[55, 0.42, "sine", 0.12], [43, 0.5, "sine", 0.1]]),
  bar([[52, 0.46, "tri", 0.1]]),
];

export const SEA: NoteEvent[][] = [
  bar([[52, 0.48, "sine", 0.11], [40, 0.56, "sine", 0.1]]),
  bar([[55, 0.42, "tri", 0.09]]),
  bar([[59, 0.48, "sine", 0.11], [43, 0.56, "sine", 0.1]]),
  bar([[62, 0.42, "tri", 0.09]]),
  bar([[64, 0.48, "sine", 0.11], [40, 0.56, "sine", 0.1]]),
  bar([[62, 0.42, "tri", 0.09]]),
  bar([[59, 0.48, "sine", 0.11], [47, 0.56, "sine", 0.1]]),
  bar([[55, 0.5, "tri", 0.09]]),
];

export const ISLAND: NoteEvent[][] = [
  bar([[48, 0.46, "sine", 0.11], [36, 0.54, "sine", 0.1]]),
  bar([[52, 0.4, "tri", 0.09]]),
  bar([[55, 0.46, "sine", 0.11], [43, 0.54, "sine", 0.1]]),
  bar([[52, 0.4, "tri", 0.09]]),
  bar([[53, 0.46, "sine", 0.11], [41, 0.54, "sine", 0.1]]),
  bar([[57, 0.4, "tri", 0.09]]),
  bar([[55, 0.46, "sine", 0.11], [43, 0.54, "sine", 0.1]]),
  bar([[50, 0.5, "tri", 0.09]]),
];

export const BOSS: NoteEvent[][] = [
  bar([[45, 0.28, "sine", 0.14], [33, 0.36, "sine", 0.13]]),
  bar([[48, 0.24, "tri", 0.11]]),
  bar([[52, 0.28, "sine", 0.14], [33, 0.36, "sine", 0.13]]),
  bar([[51, 0.24, "tri", 0.11]]),
  bar([[48, 0.28, "sine", 0.14], [36, 0.36, "sine", 0.13]]),
  bar([[45, 0.24, "tri", 0.11]]),
  bar([[43, 0.28, "sine", 0.14], [31, 0.36, "sine", 0.13]]),
  bar([[40, 0.3, "tri", 0.11]]),
];

export const PATTERNS: Record<Exclude<MusicTrack, "none">, NoteEvent[][]> = {
  title: TITLE,
  sea: SEA,
  island: ISLAND,
  boss: BOSS,
};

export function patternUsesOnlyWarmWaves(): boolean {
  return Object.values(PATTERNS).every((pattern) =>
    pattern.every((beat) => beat.every((event) => event.ch === "sine" || event.ch === "tri")),
  );
}

export const soundEngine = new SoundEngine();
