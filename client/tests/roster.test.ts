import { describe, expect, it } from "vitest";
import { rivalRoster } from "../src/core/roster";
import { generateWorld } from "../src/core/world";

describe("rival roster and island names", () => {
  it("never assigns the local captain handle to an AI sailor", () => {
    const roster = rivalRoster("@kairo");
    expect(roster).not.toContain("@kairo");
    expect(new Set(roster).size).toBe(roster.length);
    expect(roster.length).toBeGreaterThanOrEqual(6);
  });

  it("gives every island a unique poetic name", () => {
    const world = generateWorld(424242);
    const names = world.islands.map((island) => island.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.some((name) => /\d/.test(name))).toBe(false);
    expect(names).toContain("Sunspire Observatory");
    expect(names).toContain("Tideglass Atoll");
  });
});
