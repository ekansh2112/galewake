import { SONGS, compose, songKey, type Composition, type DrumKind, type NoteEvent } from "./music";

export type { NoteEvent } from "./music";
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
  private songId = "";
  private song: Composition | null = null;
  private step = 0;
  private nextStepAt = 0;
  private songBus: GainNode | null = null;
  private echoIn: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private intensity = 0;
  private readonly compositions = new Map<string, Composition>();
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
    // Pitched music voices go through the warm low-pass; drums skip it so they stay crisp.
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.ctx.destination);
    // A soft echo on the lead gives the tunes some room.
    this.echoIn = this.ctx.createGain();
    this.echoIn.gain.value = 0.22;
    this.echoDelay = this.ctx.createDelay(1.5);
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.3;
    this.echoIn.connect(this.echoDelay);
    this.echoDelay.connect(feedback);
    feedback.connect(this.echoDelay);
    this.echoDelay.connect(this.musicFilter);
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

  /**
   * Play a track; islands pass their id to get their own song. Switching crossfades, and the
   * scheduler queues notes slightly ahead on the audio clock so timing stays tight.
   */
  playMusic(track: MusicTrack, variant?: string): void {
    const id = track === "none" ? "" : songKey(track, variant);
    if (this.track === track && this.songId === id) return;
    this.track = track;
    this.songId = id;
    this.fadeOutSong();
    if (!id) {
      if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
      this.musicTimer = null;
      this.song = null;
      return;
    }
    this.song = this.composition(id);
    this.step = 0;
    this.nextStepAt = 0;
    if (this.musicTimer === null) this.musicTimer = window.setInterval(() => this.scheduleMusic(), 25);
  }

  /** 0 calm, 1 wanted (arpeggio and hats join), 2 chased (the full drum kit). */
  setIntensity(level: number): void {
    this.intensity = Math.max(0, Math.min(2, Math.round(level)));
  }

  get musicIntensity(): number {
    return this.intensity;
  }

  get currentSong(): string {
    return this.songId;
  }

  private composition(id: string): Composition {
    let c = this.compositions.get(id);
    if (!c) {
      c = compose(SONGS[id]!);
      this.compositions.set(id, c);
    }
    return c;
  }

  private fadeOutSong(): void {
    if (!this.ctx || !this.songBus) return;
    const bus = this.songBus;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + 0.7);
    window.setTimeout(() => bus.disconnect(), 900);
    this.songBus = null;
  }

  private scheduleMusic(): void {
    const song = this.song;
    if (!this.ctx || !this.musicFilter || !this.musicGain || !song || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (!this.songBus) {
      this.songBus = this.ctx.createGain();
      this.songBus.gain.setValueAtTime(0, now);
      this.songBus.gain.linearRampToValueAtTime(1, now + 0.9);
      this.songBus.connect(this.musicFilter);
      if (this.echoDelay) this.echoDelay.delayTime.value = song.stepSec * 3;
      this.nextStepAt = now + 0.05;
    }
    // After a stall (a hidden tab), pick up from now instead of rushing to catch up.
    if (this.nextStepAt < now - 0.2) this.nextStepAt = now + 0.05;
    while (this.nextStepAt < now + 0.15) {
      const index = this.step % song.steps.length;
      const when = this.nextStepAt + (index % 2 === 1 ? song.swing * song.stepSec : 0);
      for (const event of song.steps[index] ?? []) {
        if ((event.layer ?? 0) > this.intensity) continue;
        this.tone(when, midi(event.n), event.d, event.ch, event.vol ?? 0.12, this.songBus, event.echo ? this.echoIn : null);
      }
      for (const hit of song.drums[index] ?? []) {
        if (hit.layer > this.intensity) continue;
        this.drum(when, hit.kind, hit.vol);
      }
      this.step += 1;
      this.nextStepAt += song.stepSec;
    }
  }

  /** Synth drums: a pitch-dropping sine kick, a noise snare and a ticking hat. */
  private drum(when: number, kind: DrumKind, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    if (kind === "kick") {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(130, when);
      osc.frequency.exponentialRampToValueAtTime(42, when + 0.14);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(0.42 * vol, when + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + 0.25);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseSource();
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === "hat" ? "highpass" : "bandpass";
    filter.frequency.value = kind === "hat" ? 6500 : 1700;
    const gain = this.ctx.createGain();
    const len = kind === "hat" ? 0.035 : 0.13;
    gain.gain.setValueAtTime((kind === "hat" ? 0.05 : 0.2) * vol, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + len);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(when, Math.random());
    src.stop(when + len + 0.02);
    if (kind === "snare") this.tone(when, 190, 0.05, "tri", 0.06 * vol, this.musicGain);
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

  private noiseSource(): AudioBuffer {
    if (!this.noiseBuffer) {
      const ctx = this.ctx!;
      const len = ctx.sampleRate * 2;
      this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  /** Filtered noise that swells in and out, used for surf, wind and crackle. */
  private noise(when: number, dur: number, vol: number, lowpassHz: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseSource();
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

  private tone(
    when: number,
    freq: number,
    dur: number,
    type: "sine" | "tri",
    vol: number,
    dest?: AudioNode | null,
    echo?: AudioNode | null,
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
    if (echo) gain.connect(echo);
    osc.start(when);
    osc.stop(when + dur + SYNTH_DEFAULTS.releaseMs / 1000 + 0.02);
  }
}

/** Every song's pitched steps, by track (islands use Lantern Quay's here). */
export const PATTERNS: Record<Exclude<MusicTrack, "none">, NoteEvent[][]> = {
  title: compose(SONGS.title!).steps,
  sea: compose(SONGS.sea!).steps,
  island: compose(SONGS["island:lantern-quay"]!).steps,
  boss: compose(SONGS.boss!).steps,
};

export function patternUsesOnlyWarmWaves(): boolean {
  return Object.values(PATTERNS).every((pattern) =>
    pattern.every((beat) => beat.every((event) => event.ch === "sine" || event.ch === "tri")),
  );
}

export const soundEngine = new SoundEngine();
