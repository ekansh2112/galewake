import {
  FOOT_ACCEL,
  FOOT_WALK_SPEED,
  SEA_ACCEL,
  SEA_DRAG,
  SEA_MAX_SPEED,
  SEA_TURN_RATE,
  expApproach,
  turnToward,
} from "./stickMath";

/** Cap a hitch so a stalled frame cannot teleport the player, while 10 fps (100 ms) still counts in full. */
export const MAX_FRAME_DT_MS = 100;
export const VIEW_WIDTH = 1280;

export const MARINE_PATROL_SPEED = 80;
export {
  MARINE_CHASE_RATIO,
  MARINE_WINDUP_MS,
  marineChaseSpeed,
  marineChaseSpeedRatio,
  marineKeepsChase,
  marineNoticeRange,
  marineShouldNotice,
} from "./marineAi";
export const MINION_SPEED = 150;
/** Below the base ship speed, so a full-sail ship can outrun a chase. */
export const SEA_PATROL_CHASE_SPEED = 230;
export const SEA_PATROL_CRUISE_SPEED = 100;
export const SEA_PATROL_TURN_RATE = 0.625;
export const WAKE_FADE_PER_SEC = 1.25;
export const PLAYER_SHOT_SPEED = 562.5;
export const ENEMY_SHOT_SPEED = 437.5;
export const SEA_DASH_IMPULSE = 210;
export const SEA_TEMPEST_IMPULSE = 260;
export const BOSS_SPEED_PER_LEGACY_UNIT = (1000 / 16) * (FOOT_WALK_SPEED / 148);

export interface ShipKinematics {
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
}

export function frameDeltaMs(delta: number): number {
  if (!Number.isFinite(delta) || delta <= 0) return 0;
  return Math.min(MAX_FRAME_DT_MS, delta);
}

export function applyShipSteer(
  state: Pick<ShipKinematics, "heading" | "vx" | "vy">,
  axisX: number,
  axisY: number,
  dtMs: number,
  dashMul = 1,
  stealthMul = 1,
  baseMaxSpeed = SEA_MAX_SPEED,
): Pick<ShipKinematics, "heading" | "vx" | "vy"> {
  const dtSec = frameDeltaMs(dtMs) / 1000;
  const mag = Math.hypot(axisX, axisY);
  const maxSpeed = baseMaxSpeed * dashMul * stealthMul;
  let heading = state.heading;
  let vx = state.vx;
  let vy = state.vy;
  if (mag > 0.02) {
    const target = Math.atan2(axisY, axisX);
    heading = turnToward(heading, target, SEA_TURN_RATE * dtSec);
    const desired = maxSpeed * Math.min(1, mag);
    vx = expApproach(vx, Math.cos(heading) * desired, SEA_ACCEL, dtSec);
    vy = expApproach(vy, Math.sin(heading) * desired, SEA_ACCEL, dtSec);
  } else {
    vx = expApproach(vx, 0, SEA_DRAG, dtSec);
    vy = expApproach(vy, 0, SEA_DRAG, dtSec);
  }
  const speed = Math.hypot(vx, vy);
  if (speed > maxSpeed) {
    vx = (vx / speed) * maxSpeed;
    vy = (vy / speed) * maxSpeed;
  }
  return { heading, vx, vy };
}

export function stepShip(
  state: ShipKinematics,
  axisX: number,
  axisY: number,
  dtMs: number,
): ShipKinematics {
  const steered = applyShipSteer(state, axisX, axisY, dtMs);
  const dtSec = frameDeltaMs(dtMs) / 1000;
  return {
    ...steered,
    x: state.x + steered.vx * dtSec,
    y: state.y + steered.vy * dtSec,
  };
}

export function stepWalker(
  x: number,
  y: number,
  axisX: number,
  axisY: number,
  speed: number,
  dtMs: number,
): { x: number; y: number } {
  const dtSec = frameDeltaMs(dtMs) / 1000;
  return {
    x: x + axisX * speed * dtSec,
    y: y + axisY * speed * dtSec,
  };
}

/** Ease foot velocity toward the stick target (px/s) so starts and stops are not instant. */
export function stepFootVelocity(
  vx: number,
  vy: number,
  targetX: number,
  targetY: number,
  dtMs: number,
): { vx: number; vy: number } {
  const dtSec = frameDeltaMs(dtMs) / 1000;
  return {
    vx: expApproach(vx, targetX, FOOT_ACCEL, dtSec),
    vy: expApproach(vy, targetY, FOOT_ACCEL, dtSec),
  };
}

export function simulateShipDistance(fps: number, seconds: number, axisX = 1, axisY = 0): number {
  const dt = 1000 / fps;
  const frames = Math.round(seconds * fps);
  let ship: ShipKinematics = { x: 0, y: 0, heading: 0, vx: 0, vy: 0 };
  for (let i = 0; i < frames; i += 1) {
    ship = stepShip(ship, axisX, axisY, dt);
  }
  return Math.hypot(ship.x, ship.y);
}

export function simulateWalkDistance(fps: number, seconds: number, speed = FOOT_WALK_SPEED): number {
  const dt = 1000 / fps;
  const frames = Math.round(seconds * fps);
  let x = 0;
  let y = 0;
  for (let i = 0; i < frames; i += 1) {
    const next = stepWalker(x, y, 1, 0, speed, dt);
    x = next.x;
    y = next.y;
  }
  return Math.hypot(x, y);
}

export function bossMoveSpeed(phase: number, maxHp: number): number {
  return (1.1 + phase * 0.35 + maxHp / 400) * BOSS_SPEED_PER_LEGACY_UNIT;
}
