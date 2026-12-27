import { SPAWN_SHIELD_MS } from "./constants";

export function grantSpawnShield(now: number, duration = SPAWN_SHIELD_MS): number {
  return now + duration;
}

export function spawnShieldActive(now: number, shieldUntil: number): boolean {
  return now < shieldUntil;
}

export function spawnShieldRemaining(now: number, shieldUntil: number): number {
  return Math.max(0, shieldUntil - now);
}

export function canTakeDamage(now: number, shieldUntil: number, iframeUntil: number): boolean {
  return now >= shieldUntil && now >= iframeUntil;
}
