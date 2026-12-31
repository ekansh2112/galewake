/** One full day at sea, in play time. A new voyage starts in the morning. */
export const DAY_CYCLE_MS = 8 * 60 * 1000;
const START_PHASE = 0.08;

export type TimeOfDay = "day" | "dusk" | "night" | "dawn";

export interface DayNight {
  /** 0..1 through the day: 0.25 is noon, 0.75 midnight. */
  phase: number;
  /** -1..1: how high the sun stands. */
  sunHeight: number;
  /** 0 by day, 1 at full night. */
  night: number;
  /** 0..1: how much sunset light there is. */
  dusk: number;
  label: TimeOfDay;
}

export function dayNightAt(playtimeMs: number): DayNight {
  const phase = (((playtimeMs / DAY_CYCLE_MS + START_PHASE) % 1) + 1) % 1;
  const sunHeight = Math.sin(phase * Math.PI * 2);
  const night = clamp01(-sunHeight * 2 + 0.25);
  const dusk = clamp01(1 - Math.abs(sunHeight) * 3);
  const label: TimeOfDay =
    sunHeight > 0.25 ? "day" : sunHeight > -0.15 ? (Math.cos(phase * Math.PI * 2) < 0 ? "dusk" : "dawn") : "night";
  return { phase, sunHeight, night, dusk, label };
}

/** Playtime that lands on a given phase, for the debug clock. */
export function playtimeForPhase(currentMs: number, phase: number): number {
  const day = Math.floor(currentMs / DAY_CYCLE_MS);
  return (day + 1) * DAY_CYCLE_MS + (phase - START_PHASE) * DAY_CYCLE_MS;
}

/** Lookouts see less far in the dark: about two thirds of their day range at full night. */
export function nightSightFactor(night: number): number {
  return 1 - 0.35 * clamp01(night);
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
