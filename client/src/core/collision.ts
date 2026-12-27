import { COLLISION_IFRAMES_MS, PLAYER_RADIUS } from "./constants";
import type { Vec2 } from "./types";

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface CollisionBody extends Vec2 {
  vx: number;
  vy: number;
}

export interface CollisionResult {
  body: CollisionBody;
  hit: boolean;
  damaged: boolean;
  obstacleId: string | null;
  iframeUntil: number;
}

export function overlaps(body: Vec2, obstacle: Obstacle, radius = PLAYER_RADIUS): boolean {
  return Math.hypot(body.x - obstacle.x, body.y - obstacle.y) < obstacle.radius + radius;
}

/** Radial bounce plus at most 1 heart, then 1.5s i-frames so the same rock cannot double-hit. */
export function resolveObstacleHit(
  body: CollisionBody,
  obstacles: Obstacle[],
  now: number,
  iframeUntil: number,
  invulnerable: boolean,
): CollisionResult {
  let next = { ...body };
  let hit = false;
  let damaged = false;
  let obstacleId: string | null = null;
  let nextIframes = iframeUntil;

  for (const obstacle of obstacles) {
    const dx = next.x - obstacle.x;
    const dy = next.y - obstacle.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const minDist = obstacle.radius + PLAYER_RADIUS;
    if (dist >= minDist) continue;
    hit = true;
    obstacleId = obstacle.id;
    const nx = dx / dist;
    const ny = dy / dist;
    next = {
      x: obstacle.x + nx * (minDist + 0.8),
      y: obstacle.y + ny * (minDist + 0.8),
      vx: nx * 42,
      vy: ny * 42,
    };
    if (!invulnerable && now >= iframeUntil) {
      damaged = true;
      nextIframes = now + COLLISION_IFRAMES_MS;
    }
  }

  return { body: next, hit, damaged, obstacleId, iframeUntil: nextIframes };
}

export function flashing(now: number, iframeUntil: number): boolean {
  return now < iframeUntil;
}
