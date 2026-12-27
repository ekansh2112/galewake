import { describe, expect, it } from "vitest";
import { COLLISION_IFRAMES_MS } from "../src/core/constants";
import { resolveObstacleHit } from "../src/core/collision";

describe("obstacle collision i-frames and knockback", () => {
  const rock = { id: "reef", x: 0, y: 0, radius: 12 };

  it("knocks the hull radially clear of the obstacle", () => {
    const result = resolveObstacleHit({ x: 10, y: 0, vx: -8, vy: 0 }, [rock], 1000, 0, false);
    expect(result.hit).toBe(true);
    expect(result.body.x).toBeGreaterThan(12);
    expect(result.body.vx).toBeGreaterThan(0);
  });

  it("deals at most one heart and then grants 1.5s i-frames", () => {
    const first = resolveObstacleHit({ x: 8, y: 0, vx: 0, vy: 0 }, [rock], 2000, 0, false);
    expect(first.damaged).toBe(true);
    expect(first.iframeUntil).toBe(2000 + COLLISION_IFRAMES_MS);
    const second = resolveObstacleHit({ x: 8, y: 0, vx: 0, vy: 0 }, [rock], 2400, first.iframeUntil, false);
    expect(second.hit).toBe(true);
    expect(second.damaged).toBe(false);
  });

  it("never damages during spawn shield invulnerability", () => {
    const result = resolveObstacleHit({ x: 8, y: 0, vx: 0, vy: 0 }, [rock], 500, 0, true);
    expect(result.hit).toBe(true);
    expect(result.damaged).toBe(false);
  });
});
