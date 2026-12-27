export const TELEGRAPH_MS = 900;
export const RELOAD_MIN_MS = 2400;
export const RELOAD_MAX_MS = 3200;
export const ENEMY_SHOT_SPEED = 44;
export const PLAYER_SHOT_SPEED = 92;

export type FirePhase = "idle" | "telegraph" | "firing" | "reload";

export interface FireCycle {
  phase: FirePhase;
  until: number;
  shotsLeft: number;
  aimX: number;
  aimY: number;
}

export function idleCycle(): FireCycle {
  return { phase: "idle", until: 0, shotsLeft: 0, aimX: 0, aimY: 0 };
}

export function reloadDuration(seed: number): number {
  const t = Math.abs(seed % 1000) / 1000;
  return RELOAD_MIN_MS + t * (RELOAD_MAX_MS - RELOAD_MIN_MS);
}

export function volleySize(seed: number): number {
  return Math.abs(seed) % 2 === 0 ? 1 : 2;
}

export function beginTelegraph(now: number, aimX: number, aimY: number, shots: number): FireCycle {
  return {
    phase: "telegraph",
    until: now + TELEGRAPH_MS,
    shotsLeft: Math.max(1, Math.min(2, shots)),
    aimX,
    aimY,
  };
}

export function telegraphReady(cycle: FireCycle, now: number): boolean {
  return cycle.phase === "telegraph" && now >= cycle.until;
}

export function afterVolley(now: number, reloadMs: number): FireCycle {
  return { phase: "reload", until: now + reloadMs, shotsLeft: 0, aimX: 0, aimY: 0 };
}

export function canBeginAim(cycle: FireCycle, now: number): boolean {
  return cycle.phase === "idle" || (cycle.phase === "reload" && now >= cycle.until);
}

export function isTelegraphing(cycle: FireCycle, now: number): boolean {
  return cycle.phase === "telegraph" && now < cycle.until;
}
