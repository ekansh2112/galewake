import { describe, expect, it } from "vitest";
import { autoDockOnUTurn, harborIsIsolated, inHarborRing, tryDock } from "../src/core/docking";

describe("manual harbor dock isolation", () => {
  it("opens the shipyard only after an explicit dock inside the ring", () => {
    expect(inHarborRing({ x: 10, y: 8 })).toBe(true);
    expect(tryDock({ x: 10, y: 8 }, false)).toBe(false);
    expect(tryDock({ x: 10, y: 8 }, true)).toBe(true);
    expect(tryDock({ x: 240, y: 0 }, true)).toBe(false);
  });

  it("never auto-docks from a U-turn inside the harbor", () => {
    expect(autoDockOnUTurn({ x: 4, y: 4 }, 0.2, 3.1)).toBe(false);
    expect(harborIsIsolated(true)).toBe(true);
    expect(harborIsIsolated(false)).toBe(false);
  });
});
