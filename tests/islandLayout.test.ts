import { describe, expect, it } from "vitest";
import {
  ISLAND_LAYOUTS,
  getIslandLayout,
  isInWater,
  isWalkable,
  lineOfSight,
  reachableFrom,
  rectsOverlap,
  shipRect,
  slideMove,
} from "../src/core/islandLayout";
import { ISLANDS } from "../src/core/worldData";
import { FOOT_WALK_SPEED } from "../src/input/stickMath";

describe("island layouts", () => {
  it("covers all six islands with a water-docked ship and a walkable spawn", () => {
    expect(Object.keys(ISLAND_LAYOUTS)).toHaveLength(6);
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      expect(isWalkable(layout, layout.spawn.x, layout.spawn.y)).toBe(true);
      expect(isInWater(layout, layout.ship.x, layout.ship.y)).toBe(true);
      expect(rectsOverlap(shipRect(layout), layout.land)).toBe(false);
      expect(rectsOverlap(shipRect(layout), layout.pier)).toBe(false);
      expect(shipRect(layout).x + shipRect(layout).w).toBeLessThan(layout.pier.x);
    }
  });

  it("makes every island at least 2.5 screens wide and tall, bigger at higher tiers", () => {
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      expect(layout.mapWidth).toBeGreaterThanOrEqual(1280 * 2.5);
      expect(layout.mapHeight).toBeGreaterThanOrEqual(720 * 2.5);
    }
    expect(getIslandLayout("iron-spire").mapWidth).toBeGreaterThan(getIslandLayout("lantern-quay").mapWidth);
  });

  it("lets the captain reach every NPC, chest, sigil and the favour item, but not the boss until the gate opens", () => {
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      const closed = reachableFrom(layout, false);
      const open = reachableFrom(layout, true);
      const name = island.id;
      expect([name, closed(layout.npc.x, layout.npc.y)]).toEqual([name, true]);
      expect([name, closed(layout.favourNpc.x, layout.favourNpc.y)]).toEqual([name, true]);
      expect([name, closed(layout.favourItem.x, layout.favourItem.y)]).toEqual([name, true]);
      for (const npc of layout.extraNpcs) expect([name, closed(npc.x, npc.y)]).toEqual([name, true]);
      for (const chest of layout.chests) expect([name, "chest", closed(chest.x, chest.y)]).toEqual([name, "chest", true]);
      for (const sigil of layout.sigils) expect([name, sigil.source, closed(sigil.x, sigil.y)]).toEqual([name, sigil.source, true]);
      expect([name, "gate front", closed(layout.bossGate.x, layout.bossGate.y + 60)]).toEqual([name, "gate front", true]);
      expect([name, "door shut", closed(layout.bossDoor.x, layout.bossDoor.y)]).toEqual([name, "door shut", false]);
      expect([name, "door open", open(layout.bossDoor.x, layout.bossDoor.y)]).toEqual([name, "door open", true]);
      expect([name, "ferry", open(layout.ferry.x, layout.ferry.y)]).toEqual([name, "ferry", true]);
    }
  });

  it("puts the boss door well over six seconds' walk from the pier", () => {
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      const straight = Math.hypot(layout.bossDoor.x - layout.spawn.x, layout.bossDoor.y - layout.spawn.y);
      expect(straight / FOOT_WALK_SPEED).toBeGreaterThan(6);
    }
  });

  it("blocks marine sight with walls and houses but not open ground", () => {
    const layout = getIslandLayout("lantern-quay");
    const c = layout.compound;
    const inside = { x: c.x + c.w / 2, y: c.y + c.h / 2 };
    const outside = { x: c.x + c.w / 2, y: c.y + c.h + 200 };
    const leftOfGate = layout.gateCollider.x - 200;
    expect(lineOfSight(layout, leftOfGate, inside.y, leftOfGate, outside.y)).toBe(false);
    expect(lineOfSight(layout, layout.spawn.x, layout.spawn.y, layout.spawn.x + 100, layout.spawn.y)).toBe(true);
  });

  it("gives every island its own favour and hazards to match its biome", () => {
    const names = new Set(ISLANDS.map((island) => getIslandLayout(island.id).favour.npcName));
    expect(names.size).toBe(6);
    expect(getIslandLayout("cinder-shoals").hazards.every((h) => h.kind === "lava")).toBe(true);
    expect(getIslandLayout("cinder-shoals").hazards.length).toBeGreaterThan(3);
    expect(getIslandLayout("mirelight-mangrove").hazards.every((h) => h.kind === "mud")).toBe(true);
    expect(getIslandLayout("lantern-quay").hazards).toHaveLength(0);
  });
});

describe("island variety", () => {
  it("keeps every road clear of walls, fences, water and trees", () => {
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      for (const path of layout.paths) {
        const hit = layout.colliders.find((c) => rectsOverlap(path, c));
        expect([island.id, hit ?? null]).toEqual([island.id, null]);
      }
    }
  });

  it("gives each island its own trial, monster and shape", () => {
    const trials = new Set(ISLANDS.map((i) => getIslandLayout(i.id).trial.kind));
    const monsters = new Set(ISLANDS.map((i) => getIslandLayout(i.id).monster));
    expect(trials.size).toBe(6);
    expect(monsters.size).toBe(6);
    const shapes = new Set(ISLANDS.map((i) => {
      const l = getIslandLayout(i.id);
      return `${Math.round(l.compound.x / 100)}:${Math.round(l.garrison.x / 100)}:${Math.round(l.pier.y / 100)}`;
    }));
    expect(shapes.size).toBe(6);
    for (const island of ISLANDS) {
      const layout = getIslandLayout(island.id);
      expect(layout.dens.length).toBeGreaterThanOrEqual(4);
      expect(layout.trial.points.length).toBeGreaterThanOrEqual(3);
      const reach = reachableFrom(layout, false);
      for (const p of [...layout.dens, ...layout.trial.points, layout.strongbox, layout.noticeBoard, ...layout.lieutenant.a ? [layout.lieutenant.a] : []]) {
        expect([island.id, p, reach(p.x, p.y)]).toEqual([island.id, p, true]);
      }
    }
    expect(getIslandLayout("cinder-shoals").lakes.some((l) => l.kind === "lava")).toBe(true);
    expect(getIslandLayout("iron-spire").lakes.length).toBeGreaterThan(0);
  });
});

describe("never stuck", () => {
  it("a captain pushed slightly into a wall can walk back out", () => {
    const layout = getIslandLayout("lantern-quay");
    const house = layout.colliders[0]!;
    // 3 px inside the bottom edge of a collider.
    let x = house.x + house.w / 2;
    let y = house.y + house.h + 16 - 3;
    expect(isWalkable(layout, x, y)).toBe(false);
    for (let i = 0; i < 20; i += 1) {
      const next = slideMove(layout, x, y, x + 1.5, y + 1.5, 16);
      x = next.x;
      y = next.y;
    }
    expect(isWalkable(layout, x, y)).toBe(true);
  });

  it("a step deeper into the wall is still refused", () => {
    const layout = getIslandLayout("lantern-quay");
    const house = layout.colliders[0]!;
    const x = house.x + house.w / 2;
    const y = house.y + house.h + 16 - 3;
    expect(slideMove(layout, x, y, x, y - 4, 16)).toEqual({ x, y });
  });
});
