import { DAY_MS, DUSK_MS } from "./constants";

export type TimeOfDay = "day" | "dusk" | "night";

export interface DayNightState {
  phase: TimeOfDay;
  multiplier: number;
  label: string;
  sky: string;
  shallow: string;
  deep: string;
  light: number;
}

export function timeOfDay(elapsedMs: number): DayNightState {
  if (elapsedMs < DAY_MS) {
    return {
      phase: "day",
      multiplier: 1,
      label: "Sunlit Day · 1.0× gold",
      sky: "#1496B8",
      shallow: "#1496B8",
      deep: "#0E7696",
      light: 1.72,
    };
  }
  if (elapsedMs < DUSK_MS) {
    const t = (elapsedMs - DAY_MS) / Math.max(1, DUSK_MS - DAY_MS);
    return {
      phase: "dusk",
      multiplier: 1.5,
      label: "Golden Dusk · 1.5× gold",
      sky: "#c9843a",
      shallow: mixHex("#1494B4", "#d08a3c", 0.35 + t * 0.2),
      deep: mixHex("#0E7696", "#8a4e28", 0.28 + t * 0.18),
      light: 1.58,
    };
  }
  return {
    phase: "night",
    multiplier: 2,
    label: "Moonlit Night · 2.0× gold",
    sky: "#1d4f78",
    shallow: "#2a7ea0",
    deep: "#163e62",
    light: 1.48,
  };
}

export function applyGoldMultiplier(gold: number, elapsedMs: number): number {
  return Math.round(gold * timeOfDay(elapsedMs).multiplier);
}

export function mixPalette(a: string, b: string, t: number): string {
  return mixHex(a, b, t);
}

function mixHex(a: string, b: string, t: number): string {
  const pa = hex(a);
  const pb = hex(b);
  const mix = (i: number) => Math.round(pa[i]! + (pb[i]! - pa[i]!) * t);
  return `#${[mix(0), mix(1), mix(2)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

function hex(value: string): [number, number, number] {
  const raw = value.replace("#", "");
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}
