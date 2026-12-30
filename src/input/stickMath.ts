export const STICK_DEADZONE = 0.15;
export const STICK_CURVE = 1.5;
export const SEA_TURN_RATE = 3.2;
export const SEA_MAX_SPEED = 175;
export const FOOT_WALK_SPEED = 148;
export const FOOT_DASH_SPEED = 268;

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
