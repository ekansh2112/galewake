/** Pure Galewake 2.0 combat, steering, Gust Dash, and fort-raid rules. */

export const GUST_COOLDOWN_MS = 2400;
export const GUST_DASH_MS = 420;
export const GUST_DASH_MULT = 2;
export const AUTO_BROADSIDE_RANGE = 168;
export const HEAVY_SALVO_RANGE = 210;
export const BROADSIDE_ARC = 0.72;
export const TURN_RATE = 7.4;
export const FORT_VAULT_GOLD = 250;
export const OUTPOST_REPAIR_COST = 50;

export interface Vec2 {
  x: number;
  y: number;
}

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

export function inBroadsideArc(
  heading: number,
  from: Vec2,
  target: Vec2,
  range = AUTO_BROADSIDE_RANGE,
  arc = BROADSIDE_ARC,
): "port" | "starboard" | null {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 18 || dist > range) return null;
  const bearing = Math.atan2(dy, dx);
  const rel = wrapAngle(bearing - heading);
  if (Math.abs(wrapAngle(rel - Math.PI / 2)) <= arc) return "starboard";
  if (Math.abs(wrapAngle(rel + Math.PI / 2)) <= arc) return "port";
  return null;
}

export function gustReady(now: number, readyAt: number): boolean {
  return now >= readyAt;
}

export function gustCooldownRatio(now: number, readyAt: number, cooldown = GUST_COOLDOWN_MS): number {
  if (now >= readyAt) return 1;
  return Math.max(0, 1 - (readyAt - now) / cooldown);
}

export function applyHeartHit(hull: number, amount = 1): { hull: number; lostHeart: boolean; sunk: boolean } {
  const next = Math.max(0, hull - amount);
  return { hull: next, lostHeart: next < hull, sunk: next <= 0 };
}

export function fortCaptured(towers: { hp: number }[]): boolean {
  return towers.length > 0 && towers.every((tower) => tower.hp <= 0);
}

export function magnetPull(coin: Vec2, ship: Vec2, dt: number, radius = 150): Vec2 {
  const dx = ship.x - coin.x;
  const dy = ship.y - coin.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist > radius) return coin;
  const pull = Math.min(1, (420 * dt) / dist);
  return { x: coin.x + dx * pull, y: coin.y + dy * pull };
}

export function objectiveLabel(kind: "fort" | "bank" | "port", meters: number, gold = 0): string {
  if (kind === "fort") return `⚔️ Fort · ${Math.round(meters)}m`;
  if (kind === "bank") return `⚓ Bank ${Math.round(gold)}G · ${Math.round(meters)}m`;
  return `⚓ Home Port · ${Math.round(meters)}m`;
}

export function damageFeed(source: string): string {
  return `${source} -1 ♥`;
}
