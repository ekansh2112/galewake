// Short vibration on button presses, with a saved on/off setting.
// Uses the Vibration API; Android's WebView needs the VIBRATE permission in the manifest.
const KEY = "galewake.hapticsMuted";

function readMuted(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export const haptics = {
  muted: readMuted(),
  /** Buzzes sent this session, read by the UI tests. */
  pulses: 0,
  tap(ms = 12): void {
    if (this.muted) return;
    this.pulses += 1;
    navigator.vibrate?.(ms);
  },
  toggle(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(KEY, this.muted ? "1" : "0");
    } catch {
      // Storage may be unavailable in private contexts.
    }
  },
};
