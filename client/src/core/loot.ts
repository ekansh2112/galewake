import type { Vec2 } from "./types";

export const LEVEL1_PICKUP = 4.0;
export const SNAP_RADIUS = 1.35;

export function pickupRadius(level: number): number {
  const lv = Math.max(1, Math.min(5, Math.floor(level)));
  return LEVEL1_PICKUP * 1.25 ** (lv - 1);
}

export function snapRadius(level: number): number {
  return Math.min(SNAP_RADIUS * 1.25 ** (Math.max(1, level) - 1), pickupRadius(level) * 0.42);
}

/** Tiny final snap only when the hull is already beside the chest. */
export function magnetPull(coin: Vec2, ship: Vec2, dt: number, snap = SNAP_RADIUS): Vec2 {
  const dx = ship.x - coin.x;
  const dy = ship.y - coin.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > snap) return coin;
  const pull = Math.min(1, (18 * dt) / dist);
  return { x: coin.x + dx * pull, y: coin.y + dy * pull };
}

export function canCollect(item: Vec2, ship: Vec2, level: number): boolean {
  return Math.hypot(item.x - ship.x, item.y - ship.y) <= pickupRadius(level);
}
