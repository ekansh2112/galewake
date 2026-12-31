import { describe, expect, it } from "vitest";
import { FOOT_WALK_SPEED } from "../src/input/stickMath";
import {
  MARINE_CHASE_RATIO_MAX,
  MARINE_CHASE_RATIO_MIN,
  MARINE_WINDUP_MS,
  marineChaseSpeed,
  marineChaseSpeedRatio,
  marineShouldNotice,
  simulateHeat0PierWalk,
} from "../src/input/marineAi";

describe("marine balance", () => {
  it("keeps chase speed at 75–85% of captain walk so a full-stick player can outrun", () => {
    const ratio = marineChaseSpeedRatio();
    expect(ratio).toBeGreaterThanOrEqual(MARINE_CHASE_RATIO_MIN);
    expect(ratio).toBeLessThanOrEqual(MARINE_CHASE_RATIO_MAX);
    expect(marineChaseSpeed()).toBeLessThan(FOOT_WALK_SPEED);
    expect(marineChaseSpeed()).toBeCloseTo(FOOT_WALK_SPEED * 0.8, 5);
  });

  it("keeps a visible wind-up before each marine hit", () => {
    expect(MARINE_WINDUP_MS).toBeGreaterThanOrEqual(400);
  });

  it("leaves Heat 0 marines passive unless the captain hits them", () => {
    expect(marineShouldNotice(0, 0, false)).toBe(false);
    expect(marineShouldNotice(0, 40, false)).toBe(false);
    expect(marineShouldNotice(0, 40, true)).toBe(true);
    expect(marineShouldNotice(1, 40, false)).toBe(true);
    expect(marineShouldNotice(2, 300, false)).toBe(false);
  });

  it("lets a Heat 0 captain walk from either Lantern Quay NPC to the pier without a marine hit", () => {
    const marines = [
      { x: 800, y: 430 },
      { x: 862, y: 476 },
    ];
    const fromSera = simulateHeat0PierWalk({
      startX: 560,
      startY: 404,
      endX: 250,
      endY: 367,
      marines,
    });
    const fromCal = simulateHeat0PierWalk({
      startX: 700,
      startY: 500,
      endX: 250,
      endY: 367,
      marines,
    });
    expect(fromSera.noticed).toBe(false);
    expect(fromSera.hits).toBe(0);
    expect(fromCal.noticed).toBe(false);
    expect(fromCal.hits).toBe(0);
  });
});
