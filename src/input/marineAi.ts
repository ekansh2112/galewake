import { FOOT_WALK_SPEED } from "./stickMath";

/** Hostile chase stays inside this band so a full-stick captain can outrun or dodge. */
export const MARINE_CHASE_RATIO = 0.8;
export const MARINE_CHASE_RATIO_MIN = 0.75;
export const MARINE_CHASE_RATIO_MAX = 0.85;
export const MARINE_NOTICE_MS = 280;
export const MARINE_WINDUP_MS = 420;
export const MARINE_RECOVER_MS = 360;
export const MARINE_HIT_RANGE = 34;
export const MARINE_STRIKE_RANGE = 42;

export function marineChaseSpeed(): number {
  return FOOT_WALK_SPEED * MARINE_CHASE_RATIO;
}

export function marineChaseSpeedRatio(): number {
  return marineChaseSpeed() / FOOT_WALK_SPEED;
}

export function marineNoticeRange(heat: number): number {
  return 160 + Math.max(0, heat) * 40;
}

/** Marines see in a cone ahead of them (about 105 degrees wide), plus a short ring all round. */
export const MARINE_VIEW_HALF_ANGLE = 0.92;
export const MARINE_CLOSE_NOTICE = 56;
/** How far past notice range a chasing marine keeps sight of the captain. */
export const MARINE_CHASE_MARGIN = 160;
export const MARINE_SEARCH_MS = 1800;

/**
 * Can this marine see the captain? Walls and houses block sight (los false).
 * angleOff is the angle between the marine's facing and the captain, in radians.
 */
export function marineSees(options: {
  heat: number;
  dist: number;
  angleOff: number;
  los: boolean;
  chasing: boolean;
  /** Night shortens sight: 1 by day, less in the dark. */
  rangeScale?: number;
}): boolean {
  if (!options.los) return false;
  const range = marineNoticeRange(options.heat) * (options.rangeScale ?? 1);
  if (options.chasing) return options.dist <= range + MARINE_CHASE_MARGIN;
  if (options.dist < MARINE_CLOSE_NOTICE) return true;
  return options.dist < range && Math.abs(options.angleOff) <= MARINE_VIEW_HALF_ANGLE;
}

/**
 * Heat 0 marines ignore a walking captain. They only turn hostile after a hit.
 * Heat 1+ marines notice within range; they do not aggro the whole quay.
 */
export function marineShouldNotice(heat: number, dist: number, provoked: boolean): boolean {
  if (provoked) return true;
  if (heat <= 0) return false;
  return dist < marineNoticeRange(heat);
}

/** A chase lasts while the marine can still see the captain; lost sight means a search. */
export function marineKeepsChase(heat: number, dist: number, provoked: boolean, los = true): boolean {
  if (!los) return false;
  if (heat <= 0 && !provoked) return false;
  return dist <= marineNoticeRange(heat) + MARINE_CHASE_MARGIN;
}

export interface MarineSim {
  x: number;
  y: number;
  homeX: number;
  patrolDir: number;
  state: "patrol" | "notice" | "chase" | "windup" | "recover";
  stateMs: number;
  provoked: boolean;
}

export interface PierWalkResult {
  hits: number;
  noticed: boolean;
  closest: number;
}

/** Walk a Heat 0 captain from an NPC to the pier and report whether any marine attacked. */
export function simulateHeat0PierWalk(options: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  marines: Array<{ x: number; y: number }>;
  dtMs?: number;
}): PierWalkResult {
  const dtMs = options.dtMs ?? 1000 / 60;
  const dtSec = dtMs / 1000;
  let px = options.startX;
  let py = options.startY;
  const marines: MarineSim[] = options.marines.map((marine, i) => ({
    x: marine.x,
    y: marine.y,
    homeX: marine.x,
    patrolDir: i % 2 === 0 ? 1 : -1,
    state: "patrol",
    stateMs: 0,
    provoked: false,
  }));
  let hits = 0;
  let noticed = false;
  let closest = Number.POSITIVE_INFINITY;
  const maxSteps = 60 * 12;

  for (let step = 0; step < maxSteps; step += 1) {
    const dx = options.endX - px;
    const dy = options.endY - py;
    const remain = Math.hypot(dx, dy);
    if (remain <= 8) break;
    const travel = Math.min(remain, FOOT_WALK_SPEED * dtSec);
    px += (dx / remain) * travel;
    py += (dy / remain) * travel;

    for (const marine of marines) {
      marine.stateMs = Math.max(0, marine.stateMs - dtMs);
      const dist = Math.hypot(px - marine.x, py - marine.y);
      closest = Math.min(closest, dist);
      if (marine.state === "patrol") {
        marine.x += marine.patrolDir * 109 * dtSec;
        if (Math.abs(marine.x - marine.homeX) > 36) marine.patrolDir *= -1;
        if (marineShouldNotice(0, dist, marine.provoked)) {
          marine.state = "notice";
          marine.stateMs = MARINE_NOTICE_MS;
          noticed = true;
        }
      } else if (marine.state === "notice") {
        noticed = true;
        if (marine.stateMs <= 0) marine.state = "chase";
      } else if (marine.state === "chase") {
        noticed = true;
        if (dist > MARINE_HIT_RANGE) {
          const ang = Math.atan2(py - marine.y, px - marine.x);
          const speed = marineChaseSpeed();
          marine.x += Math.cos(ang) * speed * dtSec;
          marine.y += Math.sin(ang) * speed * dtSec;
        } else {
          marine.state = "windup";
          marine.stateMs = MARINE_WINDUP_MS;
        }
        if (!marineKeepsChase(0, dist, marine.provoked)) marine.state = "patrol";
      } else if (marine.state === "windup") {
        noticed = true;
        if (marine.stateMs <= 0) {
          if (dist < MARINE_STRIKE_RANGE) hits += 1;
          marine.state = "recover";
          marine.stateMs = MARINE_RECOVER_MS;
        }
      } else if (marine.state === "recover" && marine.stateMs <= 0) {
        marine.state = marineShouldNotice(0, dist, marine.provoked) ? "chase" : "patrol";
      }
    }
  }

  return { hits, noticed, closest };
}
