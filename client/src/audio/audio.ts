/** CC0 orchestral music and foley. Never falls back to oscillator beeps. */

const MUTE_KEY = "galewake.mute";

type SfxName = "cannon" | "splash" | "click" | "hurt" | "coin" | "dash";

class GalewakeAudio {
  private unlocked = false;
  private muted = localStorage.getItem(MUTE_KEY) === "1";
  private music: HTMLAudioElement | null = null;
  private buffers = new Map<SfxName, HTMLAudioElement>();

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.unlocked) {
      void this.music?.play().catch(() => undefined);
      return;
    }
    this.unlocked = true;
    this.music = this.makeAudio("./assets/audio/bgm.mp3", 0.22, true);
    this.buffers.set("cannon", this.makeAudio("./assets/audio/cannon_fire.ogg", 0.55, false));
    this.buffers.set("splash", this.makeAudio("./assets/audio/cannon_miss.ogg", 0.42, false));
    this.buffers.set("click", this.makeAudio("./assets/audio/click_001.ogg", 0.4, false));
    this.buffers.set("hurt", this.makeAudio("./assets/audio/cannon_miss.ogg", 0.28, false));
    this.buffers.set("coin", this.makeAudio("./assets/audio/click_001.ogg", 0.32, false));
    this.buffers.set("dash", this.makeAudio("./assets/audio/cannon_miss.ogg", 0.22, false));
    this.applyMute();
    void this.music.play().catch(() => undefined);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    this.applyMute();
    return this.muted;
  }

  play(name: SfxName): void {
    this.unlock();
    if (this.muted) return;
    const src = this.buffers.get(name);
    if (!src) return;
    const node = src.cloneNode(true) as HTMLAudioElement;
    node.volume = src.volume;
    void node.play().catch(() => undefined);
  }

  private makeAudio(src: string, volume: number, loop: boolean): HTMLAudioElement {
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.loop = loop;
    audio.volume = volume;
    return audio;
  }

  private applyMute(): void {
    if (this.music) this.music.muted = this.muted;
    for (const clip of this.buffers.values()) clip.muted = this.muted;
  }
}

export const audio = new GalewakeAudio();

export function unlockAudio(): void {
  audio.unlock();
}
