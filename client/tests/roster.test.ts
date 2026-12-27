import { describe, expect, it } from "vitest";
import { generateWorld } from "../src/core/world";

describe("honest NPC labels and island names", () => {
  it("spawns Raider Sloop and Merchant NPCs instead of fake human handles", () => {
    const world = generateWorld(424242);
    expect(world.npcs.some((npc) => npc.kind === "raider")).toBe(true);
    expect(world.npcs.some((npc) => npc.kind === "merchant")).toBe(true);
    expect(world.npcs.every((npc) => !npc.id.includes("@"))).toBe(true);
    const fake = ["@mira", "@tala", "@solen", "@renji", "@nora", "@veyra", "@bryn"];
    expect(world.npcs.some((npc) => fake.includes(npc.id))).toBe(false);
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
