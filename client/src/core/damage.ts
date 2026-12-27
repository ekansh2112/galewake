export function applyCannonHit(hp: number, damage: number): { hp: number; removed: number; sunk: boolean } {
  const removed = Math.min(Math.max(0, hp), Math.max(0, damage));
  const next = Math.max(0, hp - removed);
  return { hp: next, removed, sunk: next <= 0 };
}

export function applyHeartHit(hull: number, hearts = 1): { hull: number; removed: number; sunk: boolean } {
  const removed = Math.min(Math.max(0, hull), Math.max(0, hearts));
  const next = Math.max(0, hull - removed);
  return { hull: next, removed, sunk: next <= 0 };
}
