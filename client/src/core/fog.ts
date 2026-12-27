import { FOG_CELL, WORLD_RADIUS } from "./constants";

export function cellKey(x: number, y: number): string {
  const cx = Math.floor((x + WORLD_RADIUS) / FOG_CELL);
  const cy = Math.floor((y + WORLD_RADIUS) / FOG_CELL);
  return `${cx}:${cy}`;
}

export function revealAround(
  revealed: Set<string>,
  x: number,
  y: number,
  radius: number,
): number {
  const minX = x - radius;
  const maxX = x + radius;
  const minY = y - radius;
  const maxY = y + radius;
  let added = 0;
  for (let wy = minY; wy <= maxY; wy += FOG_CELL * 0.5) {
    for (let wx = minX; wx <= maxX; wx += FOG_CELL * 0.5) {
      if (Math.hypot(wx - x, wy - y) <= radius) {
        const key = cellKey(wx, wy);
        if (!revealed.has(key)) {
          revealed.add(key);
          added += 1;
        }
      }
    }
  }
  revealed.add(cellKey(x, y));
  return added;
}

export function isRevealed(revealed: Set<string>, x: number, y: number): boolean {
  return revealed.has(cellKey(x, y));
}

export function serializeFog(revealed: Set<string>): string {
  return JSON.stringify([...revealed]);
}

export function deserializeFog(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}
