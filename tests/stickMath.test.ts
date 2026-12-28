import { describe, expect, it } from "vitest";
import { applyStickCurve, clampStickKnob, turnToward } from "../src/input/stickMath";

describe("stick math", () => {
  it("applies a 0.15 deadzone and a magnitude^1.5 response curve", () => {
    expect(applyStickCurve(0.1, 0).mag).toBe(0);
    const half = applyStickCurve(0.6, 0);
    expect(half.mag).toBeGreaterThan(0);
    expect(half.mag).toBeLessThan(0.6);
    expect(applyStickCurve(1, 0).mag).toBeCloseTo(1, 5);
  });

  it("clamps the thumb knob inside the outer ring", () => {
    const knob = clampStickKnob(200, 592, 128, 592, 44);
    expect(knob.knobX).toBeCloseTo(172, 5);
    expect(knob.knobY).toBeCloseTo(592, 5);
  });

  it("turns toward a target heading without snapping instantly", () => {
    const next = turnToward(0, Math.PI / 2, 0.05);
    expect(next).toBeCloseTo(0.05, 5);
  });
});
