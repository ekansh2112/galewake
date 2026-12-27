import { describe, expect, it } from "vitest";
import { regionAt } from "../src/core/archipelago";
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
import { sinkRun, createProfile, createRun, addGold } from "../src/core/economy";
import { conquerFort, fortRemainsInWorld, fortStopsFiring } from "../src/core/forts";
import { canCollect, magnetPull, pickupRadius } from "../src/core/loot";
import { radarHeadingRotation, radarOffset } from "../src/core/radar";
import { inviteUrl, normalizeRoom, shardForRoom } from "../src/core/rooms";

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
      id: "fort:shoal",
      name: "Lantern Watch",
      x: 10,
      y: 10,
      radius: 28,
      stars: 1 as const,
      vaultGold: 180,
      hp: 0,
      maxHp: 96,
      captured: false,
    });
    expect(fort.captured).toBe(true);
    expect(fortRemainsInWorld(fort)).toBe(true);
    expect(fortStopsFiring(fort)).toBe(true);
  });
});

describe("minimap heading", () => {
  it("rotates the player chevron with live ship heading", () => {
    expect(radarHeadingRotation(0)).toBeCloseTo(Math.PI / 2);
    const offset = radarOffset({ x: 10, y: 10 }, { x: 20, y: 4 }, 0.18);
    expect(offset.x).toBeCloseTo(1.8);
    expect(offset.y).toBeCloseTo(-1.08);
  });
});

describe("five cursed regions", () => {
  it("names five distinct handcrafted seas", () => {
    expect(regionAt(40, 0).name).toBe("Sunlit Shallows");
    expect(regionAt(640, -640).name).toBe("Ember Caldera");
    expect(regionAt(-640, -640).name).toBe("Wreckers' Graveyard");
    expect(regionAt(-640, 640).name).toBe("Storm Belt");
    expect(regionAt(640, 640).name).toBe("Dreadspire Atoll");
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
    expect(normalizeRoom("wake")).toBe("WAKE");
    expect(shardForRoom("PUBLIC")).toBe("default");
    expect(inviteUrl("WAKE", "https://galewake.example/play")).toContain("room=WAKE");
  });
});
