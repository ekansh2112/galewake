import { HOME_PORT_RADIUS, WORLD_RADIUS, ZONE_BOUNDS } from "./constants";
import type { ZoneId } from "./types";

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function zoneAt(x: number, y: number): ZoneId {
  const r = Math.hypot(x, y);
  if (r < ZONE_BOUNDS[1]) return 1;
  if (r < ZONE_BOUNDS[2]) return 2;
  if (r < ZONE_BOUNDS[3]) return 3;
  return 4;
}

export function zoneNameAt(x: number, y: number): string {
  const zone = zoneAt(x, y);
  if (zone === 1) return "Sunlit Atolls";
  if (zone === 2) return "Tradewind Shoals";
  if (zone === 3) return "Monsoon Maelstrom";
  return "Corsair Reach";
}

export function inHomePort(x: number, y: number): boolean {
  return Math.hypot(x, y) <= HOME_PORT_RADIUS;
}

export function clampToWorld(x: number, y: number): { x: number; y: number } {
  const r = Math.hypot(x, y);
  if (r <= WORLD_RADIUS - 40) return { x, y };
  const s = (WORLD_RADIUS - 40) / r;
  return { x: x * s, y: y * s };
}

export function oceanColor(x: number, y: number): number {
  const r = Math.hypot(x, y) / WORLD_RADIUS;
  const t = Math.min(1, Math.max(0, r));
  const c1 = { r: 0x28, g: 0xc7, b: 0xd4 };
  const c2 = { r: 0x0e, g: 0x5b, b: 0x8a };
  const rr = Math.round(c1.r + (c2.r - c1.r) * t);
  const gg = Math.round(c1.g + (c2.g - c1.g) * t);
  const bb = Math.round(c1.b + (c2.b - c1.b) * t);
  return (rr << 16) | (gg << 8) | bb;
}
