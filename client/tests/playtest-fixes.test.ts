import { describe, expect, it } from "vitest";
import { biomeAt, SEA_BIOMES } from "../src/core/biomes";
import {
  RELOAD_MIN_MS,
  TELEGRAPH_MS,
  afterVolley,
  beginTelegraph,
  canBeginAim,
  idleCycle,
  reloadDuration,
  telegraphReady,
} from "../src/core/cadence";
import { chunkHasEmptyRowboat, collectNearby, generateChunk } from "../src/core/chunks";
import { sinkRun, createProfile, createRun, addGold } from "../src/core/economy";
import { CONQUER_GOLD, conquerFort, conquerToast, fortRemainsInWorld, fortStopsFiring } from "../src/core/forts";
import { canCollect, magnetPull, pickupRadius } from "../src/core/loot";
import { radarHeadingRotation, radarOffset } from "../src/core/radar";
import { inviteUrl, normalizeRoom, sailorLabel, shardForRoom } from "../src/core/rooms";

describe("level-1 loot magnet stays tight", () => {
  it("does not pull a chest from 12-15 units away", () => {
    const chest = { x: 13.5, y: 0 };
    const ship = { x: 0, y: 0 };
    const pulled = magnetPull(chest, ship, 0.05);
    expect(pulled).toEqual(chest);
    expect(canCollect(chest, ship, 1)).toBe(false);
    expect(pickupRadius(1)).toBeGreaterThanOrEqual(3.5);
    expect(pickupRadius(1)).toBeLessThanOrEqual(4.5);
  });

  it("collects only when the hull is within the Level-1 pickup radius", () => {
    expect(canCollect({ x: 3.8, y: 0 }, { x: 0, y: 0 }, 1)).toBe(true);
    expect(pickupRadius(2) / pickupRadius(1)).toBeCloseTo(1.25);
  });
});

describe("enemy fire cadence", () => {
  it("telegraphs for 650ms then reloads for at least 2.4s", () => {
    expect(TELEGRAPH_MS).toBeGreaterThanOrEqual(500);
    const cycle = beginTelegraph(1000, 10, 0, 2);
    expect(telegraphReady(cycle, 1000 + 400)).toBe(false);
    expect(telegraphReady(cycle, 1000 + TELEGRAPH_MS)).toBe(true);
    const reload = afterVolley(2000, reloadDuration(12));
    expect(reload.until - 2000).toBeGreaterThanOrEqual(RELOAD_MIN_MS);
    expect(canBeginAim(reload, 2000 + 1000)).toBe(false);
    expect(canBeginAim(idleCycle(), 0)).toBe(true);
  });
});

describe("fort conquering", () => {
  it("keeps the fort in the world, marks it friendly, and never despawns it", () => {
    const fort = conquerFort({
      id: "fort:starter",
      name: "Redwake Fort",
      x: 10,
      y: 10,
      radius: 28,
      stars: 2 as const,
      vaultGold: 420,
      hp: 0,
      maxHp: 8,
      captured: false,
    });
    expect(fort.captured).toBe(true);
    expect(fort.hp).toBe(0);
    expect(fortRemainsInWorld(fort)).toBe(true);
    expect(fortStopsFiring(fort)).toBe(true);
    expect(conquerToast()).toBe(`⚔ FORT CONQUERED! +${CONQUER_GOLD} g`);
  });
});

describe("minimap heading", () => {
  it("rotates the player chevron with live ship heading", () => {
    expect(radarHeadingRotation(0)).toBeCloseTo(Math.PI / 2);
    expect(radarHeadingRotation(Math.PI / 2)).toBeCloseTo(Math.PI);
    const offset = radarOffset({ x: 10, y: 10 }, { x: 20, y: 4 }, 0.18);
    expect(offset.x).toBeCloseTo(1.8);
    expect(offset.y).toBeCloseTo(-1.08);
  });
});

describe("four sea biomes and no empty rowboats", () => {
  it("names four distinct distance bands", () => {
    expect(biomeAt(40, 0).name).toBe("Sunlit Shoals");
    expect(biomeAt(400, 0).name).toBe("Redwake Archipelago");
    expect(biomeAt(800, 0).name).toBe("Emerald Atolls");
    expect(biomeAt(1200, 0).name).toBe("Iron Bastion Reach");
    expect(SEA_BIOMES).toHaveLength(4);
  });

  it("never spawns decorative empty rowboats", () => {
    for (const [cx, cy] of [[0, 0], [3, -2], [8, 4], [-6, 7]] as const) {
      const chunk = generateChunk(424242, cx, cy);
      expect(chunkHasEmptyRowboat(chunk)).toBe(false);
      expect(chunk.npcs.every((npc) => npc.kind === "raider")).toBe(true);
    }
    const nearby = collectNearby(424242, 900, 40, 3);
    expect(nearby.npcs.every((npc) => npc.kind === "raider")).toBe(true);
  });

  it("varies island silhouettes across biomes", () => {
    const shoals = collectNearby(99, 120, 0, 3).islands;
    const iron = collectNearby(99, 1300, 0, 3).islands;
    const silhouettes = new Set([...shoals, ...iron].map((isle) => isle.silhouette));
    expect(silhouettes.size).toBeGreaterThan(1);
  });
});

describe("banked vs carried sink math", () => {
  it("keeps banked gold and drops only carried gold", () => {
    const profile = { ...createProfile("mira"), bankedGold: 1420 };
    let run = createRun(profile.upgrades);
    run = addGold(run, 160);
    const sunk = sinkRun(profile, run);
    expect(sunk.profile.bankedGold).toBe(1420);
    expect(sunk.lostGold).toBe(160);
    expect(sunk.run.unbankedGold).toBe(0);
  });
});

describe("multiplayer rooms", () => {
  it("normalizes public and custom invite rooms", () => {
    expect(normalizeRoom(null)).toBe("PUBLIC");
    expect(normalizeRoom("ab12")).toBe("PUBLIC");
    expect(normalizeRoom("wake")).toBe("WAKE");
    expect(shardForRoom("PUBLIC")).toBe("default");
    expect(shardForRoom("WAKE")).toBe("WAKE");
    expect(inviteUrl("WAKE", "https://galewake.example/play")).toContain("room=WAKE");
    expect(sailorLabel("Raider", true)).toContain("[BOT]");
  });
});
