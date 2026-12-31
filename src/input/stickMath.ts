export const STICK_DEADZONE = 0.18;
export const STICK_CURVE = 1.6;
export const SEA_TURN_RATE = 2.35;
/** Base ship speed (px/s). Each Sail Speed upgrade adds SAIL_SPEED_PER_LEVEL. */
export const SEA_MAX_SPEED = 280;
export const SAIL_SPEED_PER_LEVEL = 12;
export const SEA_ACCEL = 7.2;
export const SEA_DRAG = 3.6;
/** About 3 captain heights per second: crossing one screen takes ~4.3 s. */
export const FOOT_WALK_SPEED = 300;
export const FOOT_DASH_SPEED = 560;
/** Foot velocity reaches ~90% of the stick target in ~90 ms, so the captain has some weight. */
export const FOOT_ACCEL = 25;

export interface StickVector {
  x: number;
  y: number;
  mag: number;
}

export function applyStickCurve(rawX: number, rawY: number): StickVector {
  const mag = Math.hypot(rawX, rawY);
  if (mag <= STICK_DEADZONE) {
    return { x: 0, y: 0, mag: 0 };
  }
  const scaled = Math.min(1, (mag - STICK_DEADZONE) / (1 - STICK_DEADZONE));
  const curved = scaled ** STICK_CURVE;
  return {
    x: (rawX / mag) * curved,
    y: (rawY / mag) * curved,
    mag: curved,
  };
}

export function clampStickKnob(
  pointerX: number,
  pointerY: number,
  baseX: number,
  baseY: number,
  maxRadius: number,
): { knobX: number; knobY: number; rawX: number; rawY: number } {
  const dx = pointerX - baseX;
  const dy = pointerY - baseY;
  const mag = Math.hypot(dx, dy);
  if (mag <= 0.0001) {
    return { knobX: baseX, knobY: baseY, rawX: 0, rawY: 0 };
  }
  const clamped = Math.min(maxRadius, mag);
  const knobX = baseX + (dx / mag) * clamped;
  const knobY = baseY + (dy / mag) * clamped;
  return {
    knobX,
    knobY,
    rawX: (dx / mag) * (clamped / maxRadius),
    rawY: (dy / mag) * (clamped / maxRadius),
  };
}

export function turnToward(current: number, target: number, maxDelta: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
}

export function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.max(0, Math.min(1, t));
}

export function expApproach(current: number, target: number, rate: number, dtSec: number): number {
  const t = 1 - Math.exp(-rate * dtSec);
  return current + (target - current) * t;
}
