import { describe, expect, it } from "vitest";
import {
  AUTO_BROADSIDE_RANGE,
  GUST_COOLDOWN_MS,
  applyHeartHit,
  damageFeed,
  fortCaptured,
  gustCooldownRatio,
  gustReady,
  headingFromInput,
  inBroadsideArc,
  magnetPull,
  objectiveLabel,
  steerToward,
} from "../src/core/combat";
import { generateWorld } from "../src/core/world";

describe("Galewake 2.0 combat feel", () => {
  it("turns toward direct 360 input instead of tank steering", () => {
    expect(headingFromInput(0, -1)).toBeCloseTo(-Math.PI / 2);
    expect(headingFromInput(1, 0)).toBeCloseTo(0);
    const next = steerToward(0, Math.PI / 2, 7.4, 0.05);
    expect(next).toBeGreaterThan(0.3);
    expect(next).toBeLessThan(Math.PI / 2);
  });

  it("fires auto-broadside only inside the port or starboard arc", () => {
    const ship = { x: 0, y: 0 };
    expect(inBroadsideArc(0, ship, { x: 0, y: 80 })).toBe("starboard");
    expect(inBroadsideArc(0, ship, { x: 0, y: -80 })).toBe("port");
    expect(inBroadsideArc(0, ship, { x: 80, y: 0 })).toBeNull();
    expect(inBroadsideArc(0, ship, { x: 0, y: AUTO_BROADSIDE_RANGE + 20 })).toBeNull();
  });

  it("runs Gust Dash on a clean cooldown", () => {
    expect(gustReady(1000, 900)).toBe(true);
    expect(gustReady(1000, 1400)).toBe(false);
    expect(gustCooldownRatio(1000, 1000 + GUST_COOLDOWN_MS)).toBe(0);
    expect(gustCooldownRatio(1000 + GUST_COOLDOWN_MS, 1000 + GUST_COOLDOWN_MS)).toBe(1);
  });

  it("loses one heart per hit and sinks at zero", () => {
    expect(applyHeartHit(3)).toEqual({ hull: 2, lostHeart: true, sunk: false });
    expect(applyHeartHit(1)).toEqual({ hull: 0, lostHeart: true, sunk: true });
    expect(damageFeed("Fort Cannon")).toBe("Fort Cannon -1 ♥");
    expect(damageFeed("Raider Shot")).toBe("Raider Shot -1 ♥");
    expect(damageFeed("Reef Rocks")).toBe("Reef Rocks -1 ♥");
  });

  it("captures a fort only after every tower falls", () => {
    expect(fortCaptured([{ hp: 1 }, { hp: 0 }])).toBe(false);
    expect(fortCaptured([{ hp: 0 }, { hp: 0 }, { hp: 0 }])).toBe(true);
  });

  it("magnetizes nearby gold toward the hull", () => {
    const pulled = magnetPull({ x: 40, y: 0 }, { x: 0, y: 0 }, 0.05, 150);
    expect(pulled.x).toBeLessThan(40);
  });

  it("labels the opening objective in plain nautical language", () => {
    expect(objectiveLabel("fort", 180)).toBe("⚔️ Fort · 180m");
    expect(objectiveLabel("bank", 220, 340)).toBe("⚓ Bank 340G · 220m");
  });
});

describe("dense first-minute sea", () => {
  it("places a fort, crates, rings, raider, and merchant just outside Home Port", () => {
    const world = generateWorld(424242);
    expect(world.forts.length).toBeGreaterThanOrEqual(4);
    expect(world.forts.length).toBeLessThanOrEqual(6);
    const first = world.forts[0]!;
    expect(Math.hypot(first.x, first.y)).toBeLessThan(500);
    expect(first.towers.length).toBeGreaterThanOrEqual(2);
    expect(first.vaultGold).toBe(250);
    expect(world.crates.some((crate) => Math.hypot(crate.x, crate.y) < 320)).toBe(true);
    expect(world.rings.some((ring) => Math.hypot(ring.x, ring.y) < 360)).toBe(true);
    expect(world.npcs.some((npc) => npc.kind === "raider" && Math.hypot(npc.x, npc.y) < 450)).toBe(true);
    expect(world.npcs.some((npc) => npc.kind === "merchant" && Math.hypot(npc.x, npc.y) < 480)).toBe(true);
    expect(world.outposts.length).toBeGreaterThanOrEqual(2);
    expect(world.coves.length).toBeGreaterThanOrEqual(2);
  });
});
