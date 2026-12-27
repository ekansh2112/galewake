import { FIRE_RANGE } from "./constants";
import type { Vec2 } from "./types";

export interface Threat extends Vec2 {
  id: string;
}

export function aimToward(from: Vec2, to: Vec2): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function desktopAim(ship: Vec2, mouseWorld: Vec2): number {
  return aimToward(ship, mouseWorld);
}

export function mobileAim(ship: Vec2, heading: number, threats: Threat[], range = FIRE_RANGE): number {
  let best: Threat | null = null;
  let bestDist = range;
  for (const threat of threats) {
    const dist = Math.hypot(threat.x - ship.x, threat.y - ship.y);
    if (dist < bestDist) {
      best = threat;
      bestDist = dist;
    }
  }
  if (best) return aimToward(ship, best);
  return heading;
}

export interface VolleyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Symmetric volley: every ball travels along the same aim line. */
export function symmetricVolley(ship: Vec2, aim: number, speed: number, count = 3, spread = 2.1): VolleyShot[] {
  const shots: VolleyShot[] = [];
  const px = Math.cos(aim + Math.PI / 2);
  const py = Math.sin(aim + Math.PI / 2);
  const mid = (count - 1) / 2;
  for (let i = 0; i < count; i += 1) {
    const offset = (i - mid) * spread;
    shots.push({
      x: ship.x + px * offset,
      y: ship.y + py * offset,
      vx: Math.cos(aim) * speed,
      vy: Math.sin(aim) * speed,
    });
  }
  return shots;
}

export function headingsMatch(shots: VolleyShot[], epsilon = 1e-6): boolean {
  if (shots.length === 0) return true;
  const first = Math.atan2(shots[0]!.vy, shots[0]!.vx);
  return shots.every((shot) => Math.abs(Math.atan2(shot.vy, shot.vx) - first) <= epsilon);
}
