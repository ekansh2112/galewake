import { describe, expect, it } from "vitest";
import { bearingTo } from "../src/core/windglass";
import { compassNeedleTip } from "../src/ui/compassNeedle";

describe("compass needle tip", () => {
  it("points the gold tip at N, E, S, and W", () => {
    const north = compassNeedleTip(bearingTo({ x: 0, y: 10 }, { x: 0, y: 0 }), 32);
    expect(north.x).toBeCloseTo(0, 5);
    expect(north.y).toBeLessThan(-31);

    const east = compassNeedleTip(bearingTo({ x: 0, y: 0 }, { x: 10, y: 0 }), 32);
    expect(east.x).toBeGreaterThan(31);
    expect(east.y).toBeCloseTo(0, 5);

    const south = compassNeedleTip(bearingTo({ x: 0, y: 0 }, { x: 0, y: 10 }), 32);
    expect(south.x).toBeCloseTo(0, 5);
    expect(south.y).toBeGreaterThan(31);

    const west = compassNeedleTip(bearingTo({ x: 10, y: 0 }, { x: 0, y: 0 }), 32);
    expect(west.x).toBeLessThan(-31);
    expect(west.y).toBeCloseTo(0, 5);
  });
});
