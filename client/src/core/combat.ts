import { DASH_COOLDOWN_MS } from "./constants";
import type { Vec2 } from "./types";

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingFromInput(dx: number, dy: number): number | null {
  if (Math.hypot(dx, dy) < 0.12) return null;
  return Math.atan2(dy, dx);
}

export function steerToward(heading: number, desired: number, turnRate: number, dt: number): number {
  const delta = wrapAngle(desired - heading);
  const maxStep = turnRate * dt;
  if (Math.abs(delta) <= maxStep) return wrapAngle(desired);
  return wrapAngle(heading + Math.sign(delta) * maxStep);
}

export function dashReady(now: number, readyAt: number): boolean {
  return now >= readyAt;
}

export function dashCooldownRatio(now: number, readyAt: number, cooldown = DASH_COOLDOWN_MS): number {
  if (now >= readyAt) return 1;
  return Math.max(0, 1 - (readyAt - now) / cooldown);
}

export function magnetPull(coin: Vec2, ship: Vec2, dt: number, radius: number): Vec2 {
  const dx = ship.x - coin.x;
  const dy = ship.y - coin.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > radius) return coin;
  const pull = Math.min(1, (420 * dt) / dist);
  return { x: coin.x + dx * pull, y: coin.y + dy * pull };
}

export function applyHeartHit(hull: number, amount = 1): { hull: number; lostHeart: boolean; sunk: boolean } {
  const next = Math.max(0, hull - amount);
  return { hull: next, lostHeart: next < hull, sunk: next <= 0 };
}

export function fortLabel(name: string, meters: number): string {
  return `⚔️ ${name}  ${Math.round(meters)}m`;
}
