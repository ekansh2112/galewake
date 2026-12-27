import { describe, expect, it } from "vitest";
import { buildArchipelago, regionAt, spawnPoint } from "../src/core/archipelago";

describe("archipelago replaces repeating chunks", () => {
  it("rebuilds the same handcrafted layout from any seed", () => {
    expect(buildArchipelago(1).forts.map((fort) => fort.id)).toEqual(buildArchipelago(99).forts.map((fort) => fort.id));
  });

  it("keeps spawn in Sunlit Shallows near Safe Harbor", () => {
    const spawn = spawnPoint(1);
    expect(regionAt(spawn.x, spawn.y).id).toBe("sunlit_shallows");
    expect(Math.hypot(spawn.x, spawn.y)).toBeLessThan(160);
  });
});

