import { describe, expect, it } from "vitest";
import { FOOT_WALK_SPEED, SEA_MAX_SPEED, STICK_CURVE, STICK_DEADZONE } from "../src/input/stickMath";
import {
  VIEW_WIDTH,
  frameDeltaMs,
  simulateShipDistance,
  simulateWalkDistance,
} from "../src/input/movement";

function relativeGap(values: number[]): number {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (max - min) / ((max + min) / 2);
}

describe("movement timing", () => {
  it("keeps the joystick deadzone and response curve", () => {
    expect(STICK_DEADZONE).toBe(0.18);
    expect(STICK_CURVE).toBe(1.6);
  });

  it("crosses a screen width in the requested real-world windows", () => {
    expect(VIEW_WIDTH / FOOT_WALK_SPEED).toBeGreaterThanOrEqual(2.5);
    expect(VIEW_WIDTH / FOOT_WALK_SPEED).toBeLessThanOrEqual(3);
    expect(VIEW_WIDTH / SEA_MAX_SPEED).toBeGreaterThanOrEqual(3);
    expect(VIEW_WIDTH / SEA_MAX_SPEED).toBeLessThanOrEqual(4);
  });

  it("counts frames down to 10 fps in full and only caps longer hitches", () => {
    expect(frameDeltaMs(1000 / 30)).toBeCloseTo(1000 / 30, 5);
    expect(frameDeltaMs(80)).toBe(80);
    expect(frameDeltaMs(100)).toBe(100);
    expect(frameDeltaMs(400)).toBe(100);
  });

  it("covers the same distance at 10, 15, 30, 60, and 120 fps over two seconds", () => {
    const walk = [10, 15, 30, 60, 120].map((fps) => simulateWalkDistance(fps, 2));
    const sail = [10, 15, 30, 60, 120].map((fps) => simulateShipDistance(fps, 2));
    expect(relativeGap(walk)).toBeLessThan(0.02);
    // Ship acceleration integrates per frame, so 10 fps runs about 2% ahead of 120 fps.
    expect(relativeGap(sail)).toBeLessThan(0.03);
    expect(walk[1]).toBeCloseTo(FOOT_WALK_SPEED * 2, 5);
  });
});
