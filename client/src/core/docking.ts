import { HARBOR_DOCK_RADIUS } from "./constants";
import type { Vec2 } from "./types";

export function inHarborRing(pos: Vec2, radius = HARBOR_DOCK_RADIUS): boolean {
  return Math.hypot(pos.x, pos.y) <= radius;
}

/** Harbor overlay opens only from an explicit dock action while inside the ring. */
export function tryDock(pos: Vec2, explicitDock: boolean): boolean {
  return explicitDock && inHarborRing(pos);
}

export function autoDockOnUTurn(_pos: Vec2, _heading: number, _prevHeading: number): boolean {
  return false;
}

export function harborIsIsolated(docked: boolean): boolean {
  return docked;
}
