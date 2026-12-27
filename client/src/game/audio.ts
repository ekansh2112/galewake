/** Web Audio nautical soundtrack and juicy combat SFX. Unlocks on first gesture. */

const MUTE_KEY = "galewake.mute";

type SfxName =
  | "cannon"
  | "hit"
  | "hurt"
  | "coin"
  | "smash"
  | "gust"
  | "ring"
  | "explode"
  | "fanfare"
  | "bank";

class GalewakeAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private started = false;
  private muted = localStorage.getItem(MUTE_KEY) === "1";
  private step = 0;
  private coinCombo = 0;
  private coinComboAt = 0;

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.sfxGain.gain.value = 0.28;
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyMute();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (!this.started) {
      this.started = true;
      this.startSurf();
      this.tickMusic();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    this.applyMute();
    return this.muted;
  }

  play(name: SfxName): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (name === "cannon") this.boom(now, 90, 0.28);
    if (name === "hit") this.noiseBurst(now, 0.12, 900, 0.22);
    if (name === "hurt") this.thud(now);
    if (name === "coin") this.coin(now);
    if (name === "smash") this.noiseBurst(now, 0.16, 500, 0.26);
    if (name === "gust") this.whoosh(now);
    if (name === "ring") this.chime(now, 740, 0.18);
    if (name === "explode") this.boom(now, 60, 0.4);
    if (name === "fanfare") this.fanfare(now);
    if (name === "bank") this.chime(now, 520, 0.22);
  }

  private applyMute(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : 1;
  }

  private tickMusic(): void {
    if (!this.ctx) return;
    const melody = [392, 440, 494, 523, 494, 440, 392, 330, 349, 392, 440, 392, 330, 294, 330, 392];
    const bass = [98, 98, 110, 123, 98, 87, 98, 110];
    const note = melody[this.step % melody.length] ?? 392;
    const bassNote = bass[Math.floor(this.step / 2) % bass.length] ?? 98;
    this.pluck(note, 0.16, "triangle");
    if (this.step % 2 === 0) this.pluck(bassNote, 0.22, "sine");
    this.step += 1;
    window.setTimeout(() => this.tickMusic(), 280);
  }

  private pluck(freq: number, dur: number, type: OscillatorType): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.9, this.ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start();
    osc.stop(this.ctx.currentTime + dur + 0.02);
  }

  private startSurf(): void {
    if (!this.ctx || !this.musicGain) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.35;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.18;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start();
  }

  private boom(now: number, freq: number, dur: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + dur);
    gain.gain.setValueAtTime(0.8, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur);
    this.noiseBurst(now, dur, 300, 0.3);
  }

  private thud(now: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + 0.18);
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private coin(now: number): void {
    if (now - this.coinComboAt / 1000 > 0.8) this.coinCombo = 0;
    this.coinCombo += 1;
    this.coinComboAt = now * 1000;
    this.chime(now, 660 + this.coinCombo * 40, 0.12);
  }

  private chime(now: number, freq: number, dur: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + dur);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  private whoosh(now: number): void {
    this.noiseBurst(now, 0.28, 1400, 0.24);
  }

  private fanfare(now: number): void {
    this.chime(now, 523, 0.16);
    this.chime(now + 0.12, 659, 0.16);
    this.chime(now + 0.24, 784, 0.28);
  }

  private noiseBurst(now: number, dur: number, cutoff: number, vol: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }
}

export const audio = new GalewakeAudio();

export function unlockAudio(): void {
  audio.unlock();
}
