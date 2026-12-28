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
  | "victory"
  | "dash";

const MUSIC_KEY = "galewake.musicMuted";
const SFX_KEY = "galewake.sfxMuted";

interface NoteEvent {
  t: number;
  n: number;
  d: number;
  ch: "pulse" | "tri" | "noise";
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
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.18;
    this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.28;
    this.musicGain.connect(this.ctx.destination);
    this.sfxGain.connect(this.ctx.destination);
  }

  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    writeFlag(MUSIC_KEY, muted);
    if (this.musicGain) this.musicGain.gain.value = muted ? 0 : 0.18;
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    writeFlag(SFX_KEY, muted);
    if (this.sfxGain) this.sfxGain.gain.value = muted ? 0 : 0.28;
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
    const bpm = track === "boss" ? 148 : track === "title" ? 96 : track === "island" ? 108 : 118;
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
        this.noiseBurst(now, 0.22, 180, 0.5);
        this.tone(now, 90, 0.18, "tri", 0.4);
        break;
      case "splash":
        this.noiseBurst(now, 0.16, 900, 0.28);
        break;
      case "slash":
        this.tone(now, 620, 0.08, "pulse", 0.22);
        this.tone(now + 0.04, 880, 0.07, "pulse", 0.16);
        break;
      case "tempest":
        this.tone(now, 520, 0.12, "pulse", 0.24);
        this.tone(now + 0.08, 780, 0.16, "tri", 0.2);
        break;
      case "cinder":
        this.noiseBurst(now, 0.2, 240, 0.3);
        this.tone(now, 180, 0.18, "tri", 0.22);
        break;
      case "tide":
        this.tone(now, 220, 0.2, "tri", 0.28);
        this.noiseBurst(now, 0.18, 500, 0.2);
        break;
      case "shadow":
        this.tone(now, 140, 0.22, "tri", 0.2);
        this.tone(now + 0.1, 90, 0.18, "pulse", 0.12);
        break;
      case "hit":
        this.tone(now, 160, 0.08, "pulse", 0.26);
        this.noiseBurst(now, 0.08, 400, 0.18);
        break;
      case "telegraph":
        this.tone(now, 740, 0.07, "pulse", 0.16);
        break;
      case "coin":
        this.tone(now, 880, 0.08, "pulse", 0.2);
        this.tone(now + 0.07, 1174, 0.1, "pulse", 0.18);
        break;
      case "chest":
        this.tone(now, 523, 0.08, "tri", 0.2);
        this.tone(now + 0.08, 659, 0.08, "tri", 0.2);
        this.tone(now + 0.16, 784, 0.12, "tri", 0.22);
        break;
      case "bottle":
        this.tone(now, 988, 0.06, "pulse", 0.18);
        this.tone(now + 0.05, 1318, 0.1, "tri", 0.16);
        break;
      case "click":
        this.tone(now, 440, 0.04, "pulse", 0.12);
        break;
      case "victory":
        this.tone(now, 523, 0.12, "pulse", 0.22);
        this.tone(now + 0.12, 659, 0.12, "pulse", 0.22);
        this.tone(now + 0.24, 784, 0.18, "pulse", 0.24);
        this.tone(now + 0.42, 1046, 0.28, "tri", 0.22);
        break;
      case "dash":
        this.noiseBurst(now, 0.1, 700, 0.16);
        this.tone(now, 300, 0.08, "tri", 0.12);
        break;
    }
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || this.track === "none") return;
    const pattern = PATTERNS[this.track];
    const beat = this.step % pattern.length;
    const events = pattern[beat] ?? [];
    const now = this.ctx.currentTime;
    for (const event of events) {
      if (event.ch === "noise") {
        this.noiseBurst(now, event.d, 1800, (event.vol ?? 0.08) * 0.7, this.musicGain);
      } else {
        this.tone(now, midi(event.n), event.d, event.ch, event.vol ?? 0.16, this.musicGain);
      }
    }
    this.step += 1;
  }

  private tone(
    when: number,
    freq: number,
    dur: number,
    type: "pulse" | "tri" | "sine" | "sawtooth" | "square",
    vol: number,
    dest?: GainNode,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type === "pulse" ? "square" : type === "tri" ? "triangle" : type;
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(vol, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(gain);
    gain.connect(dest ?? this.sfxGain ?? this.ctx.destination);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private noiseBurst(
    when: number,
    dur: number,
    cutoff: number,
    vol: number,
    dest?: GainNode,
  ): void {
    if (!this.ctx) return;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest ?? this.sfxGain ?? this.ctx.destination);
    src.start(when);
    src.stop(when + dur + 0.02);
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

const TITLE: NoteEvent[][] = [
  bar([[69, 0.18, "pulse", 0.14], [45, 0.28, "tri", 0.16]]),
  bar([[72, 0.16, "pulse", 0.12]]),
  bar([[76, 0.18, "pulse", 0.14], [48, 0.28, "tri", 0.16]]),
  bar([[74, 0.16, "pulse", 0.12]]),
  bar([[72, 0.18, "pulse", 0.14], [45, 0.28, "tri", 0.16]]),
  bar([[69, 0.16, "pulse", 0.12]]),
  bar([[67, 0.18, "pulse", 0.14], [43, 0.28, "tri", 0.16]]),
  bar([[64, 0.2, "pulse", 0.12], [0, 0.04, "noise", 0.05]]),
  bar([[69, 0.18, "pulse", 0.14], [45, 0.28, "tri", 0.16]]),
  bar([[72, 0.16, "pulse", 0.12]]),
  bar([[76, 0.18, "pulse", 0.14], [52, 0.28, "tri", 0.16]]),
  bar([[79, 0.16, "pulse", 0.13]]),
  bar([[76, 0.18, "pulse", 0.14], [48, 0.28, "tri", 0.16]]),
  bar([[74, 0.16, "pulse", 0.12]]),
  bar([[72, 0.22, "pulse", 0.14], [45, 0.3, "tri", 0.16]]),
  bar([[69, 0.24, "pulse", 0.12]]),
];

const SEA: NoteEvent[][] = [
  bar([[64, 0.16, "pulse", 0.13], [40, 0.26, "tri", 0.15]]),
  bar([[67, 0.14, "pulse", 0.12]]),
  bar([[71, 0.16, "pulse", 0.13], [43, 0.26, "tri", 0.15]]),
  bar([[74, 0.14, "pulse", 0.12], [0, 0.03, "noise", 0.04]]),
  bar([[76, 0.16, "pulse", 0.14], [40, 0.26, "tri", 0.15]]),
  bar([[74, 0.14, "pulse", 0.12]]),
  bar([[71, 0.16, "pulse", 0.13], [47, 0.26, "tri", 0.15]]),
  bar([[67, 0.18, "pulse", 0.12]]),
  bar([[69, 0.16, "pulse", 0.13], [45, 0.26, "tri", 0.15]]),
  bar([[72, 0.14, "pulse", 0.12]]),
  bar([[76, 0.16, "pulse", 0.14], [48, 0.26, "tri", 0.15]]),
  bar([[79, 0.14, "pulse", 0.13], [0, 0.03, "noise", 0.04]]),
  bar([[76, 0.16, "pulse", 0.13], [43, 0.26, "tri", 0.15]]),
  bar([[74, 0.14, "pulse", 0.12]]),
  bar([[71, 0.18, "pulse", 0.13], [40, 0.28, "tri", 0.15]]),
  bar([[64, 0.2, "pulse", 0.12]]),
];

const ISLAND: NoteEvent[][] = [
  bar([[60, 0.18, "tri", 0.14], [36, 0.28, "tri", 0.14]]),
  bar([[64, 0.16, "pulse", 0.1]]),
  bar([[67, 0.18, "tri", 0.14], [43, 0.28, "tri", 0.14]]),
  bar([[64, 0.16, "pulse", 0.1]]),
  bar([[65, 0.18, "tri", 0.14], [41, 0.28, "tri", 0.14]]),
  bar([[69, 0.16, "pulse", 0.1]]),
  bar([[67, 0.18, "tri", 0.14], [43, 0.28, "tri", 0.14]]),
  bar([[62, 0.2, "pulse", 0.1]]),
  bar([[60, 0.18, "tri", 0.14], [36, 0.28, "tri", 0.14]]),
  bar([[64, 0.16, "pulse", 0.1]]),
  bar([[67, 0.18, "tri", 0.14], [40, 0.28, "tri", 0.14]]),
  bar([[71, 0.16, "pulse", 0.11]]),
  bar([[72, 0.18, "tri", 0.14], [43, 0.28, "tri", 0.14]]),
  bar([[67, 0.16, "pulse", 0.1]]),
  bar([[64, 0.2, "tri", 0.14], [36, 0.3, "tri", 0.14]]),
  bar([[60, 0.22, "pulse", 0.1]]),
];

const BOSS: NoteEvent[][] = [
  bar([[57, 0.12, "pulse", 0.16], [33, 0.2, "tri", 0.18], [0, 0.04, "noise", 0.07]]),
  bar([[60, 0.1, "pulse", 0.14]]),
  bar([[64, 0.12, "pulse", 0.16], [33, 0.2, "tri", 0.18]]),
  bar([[63, 0.1, "pulse", 0.14], [0, 0.04, "noise", 0.07]]),
  bar([[60, 0.12, "pulse", 0.16], [36, 0.2, "tri", 0.18]]),
  bar([[57, 0.1, "pulse", 0.14]]),
  bar([[55, 0.12, "pulse", 0.16], [31, 0.2, "tri", 0.18], [0, 0.04, "noise", 0.07]]),
  bar([[52, 0.12, "pulse", 0.14]]),
  bar([[57, 0.12, "pulse", 0.16], [33, 0.2, "tri", 0.18], [0, 0.04, "noise", 0.07]]),
  bar([[60, 0.1, "pulse", 0.14]]),
  bar([[64, 0.12, "pulse", 0.16], [36, 0.2, "tri", 0.18]]),
  bar([[67, 0.1, "pulse", 0.15], [0, 0.04, "noise", 0.07]]),
  bar([[69, 0.12, "pulse", 0.16], [33, 0.2, "tri", 0.18]]),
  bar([[67, 0.1, "pulse", 0.14]]),
  bar([[64, 0.12, "pulse", 0.16], [31, 0.22, "tri", 0.18], [0, 0.04, "noise", 0.07]]),
  bar([[60, 0.14, "pulse", 0.14]]),
];

const PATTERNS: Record<Exclude<MusicTrack, "none">, NoteEvent[][]> = {
  title: TITLE,
  sea: SEA,
  island: ISLAND,
  boss: BOSS,
};

export const soundEngine = new SoundEngine();
