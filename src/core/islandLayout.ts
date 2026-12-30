import type { IslandId } from "./types";
import { ISLANDS } from "./worldData";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface IslandLayout {
  islandId: IslandId;
  spawn: { x: number; y: number };
  ship: { x: number; y: number };
  water: Rect;
  land: Rect;
  pier: Rect;
  colliders: Rect[];
  npc: { x: number; y: number };
  extraNpcs: Array<{ x: number; y: number; name: string; sprite: string; rumor: string }>;
  chests: Array<{ x: number; y: number }>;
  bossGate: { x: number; y: number };
  houses: Array<{ x: number; y: number; redRoof: boolean }>;
  trees: Array<{ x: number; y: number }>;
  mapWidth: number;
  mapHeight: number;
}

const WATER: Rect = { x: 0, y: 0, w: 200, h: 720 };
const LAND: Rect = { x: 200, y: 0, w: 1080, h: 720 };
const PIER: Rect = { x: 148, y: 328, w: 204, h: 78 };

function houseCollider(x: number, y: number): Rect {
  return { x: x - 8, y: y - 8, w: 208, h: 200 };
}

function treeCollider(x: number, y: number): Rect {
  return { x: x - 18, y: y - 10, w: 36, h: 42 };
}

function layoutForIsland(islandId: IslandId): IslandLayout {
  const island = ISLANDS.find((entry) => entry.id === islandId);
  if (!island) {
    throw new Error(`Unknown island ${islandId}`);
  }

  const houses =
    island.biome === "bell-market"
      ? [
          { x: 470, y: 56, redRoof: true },
          { x: 710, y: 56, redRoof: false },
          { x: 950, y: 56, redRoof: true },
        ]
      : island.biome === "iron-citadel"
        ? [
            { x: 500, y: 56, redRoof: false },
            { x: 760, y: 56, redRoof: false },
          ]
        : [
            { x: 500, y: 56, redRoof: true },
            { x: 760, y: 56, redRoof: island.biome !== "cinder-volcanic" },
          ];

  const trees =
    island.biome === "lantern-harbor"
      ? [
          { x: 1088, y: 250 },
          { x: 430, y: 300 },
          { x: 1240, y: 520 },
          { x: 1380, y: 280 },
          { x: 1460, y: 560 },
          { x: 980, y: 600 },
        ]
      : island.biome === "glass-reef"
        ? [
            { x: 900, y: 250 },
            { x: 1040, y: 310 },
          ]
        : island.biome === "mire-mangrove"
          ? [
              { x: 840, y: 230 },
              { x: 1000, y: 280 },
            ]
          : island.biome === "cinder-volcanic"
            ? [{ x: 1040, y: 250 }]
            : island.biome === "iron-citadel"
              ? [{ x: 1100, y: 250 }]
              : [{ x: 1080, y: 250 }];

  const colliders: Rect[] = [
    ...houses.map((house) => houseCollider(house.x, house.y)),
    ...trees.map((tree) => treeCollider(tree.x, tree.y)),
    { x: 1128, y: 96, w: 120, h: 92 },
  ];

  if (island.biome === "bell-market") {
    for (const x of [500, 640, 820, 980]) {
      colliders.push({ x: x - 28, y: 300, w: 56, h: 48 });
    }
  }
  if (island.biome === "iron-citadel") {
    colliders.push({ x: 1060, y: 330, w: 70, h: 56 });
  }

  const lantern = island.biome === "lantern-harbor";
  const mapWidth = lantern ? 1600 : 1280;
  const mapHeight = 720;
  const land = lantern ? { x: 200, y: 0, w: 1400, h: 720 } : LAND;
  const water = lantern ? { x: 0, y: 0, w: 200, h: 720 } : WATER;

  return {
    islandId,
    spawn: { x: 392, y: 468 },
    ship: { x: 74, y: 368 },
    water,
    land,
    pier: PIER,
    colliders,
    npc: { x: 560, y: 404 },
    extraNpcs: lantern
      ? [
          {
            x: 700,
            y: 500,
            name: "Netmender Cal",
            sprite: "px_npc_fisher",
            rumor: "Glassreef divers swear the tide bells ring before a squall.",
          },
        ]
      : [],
    chests: [
      { x: 940, y: 500 },
      { x: 780, y: 540 },
    ],
    bossGate: { x: 1184, y: 176 },
    houses,
    trees,
    mapWidth,
    mapHeight,
  };
}

export const ISLAND_LAYOUTS: Record<IslandId, IslandLayout> = {
  "lantern-quay": layoutForIsland("lantern-quay"),
  "cinder-shoals": layoutForIsland("cinder-shoals"),
  bellmarket: layoutForIsland("bellmarket"),
  glassreef: layoutForIsland("glassreef"),
  "mirelight-mangrove": layoutForIsland("mirelight-mangrove"),
  "iron-spire": layoutForIsland("iron-spire"),
};

export function getIslandLayout(islandId: IslandId): IslandLayout {
  return ISLAND_LAYOUTS[islandId];
}

export function rectContains(rect: Rect, x: number, y: number, pad = 0): boolean {
  return x >= rect.x - pad && x <= rect.x + rect.w + pad && y >= rect.y - pad && y <= rect.y + rect.h + pad;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function circleHitsRect(x: number, y: number, radius: number, rect: Rect): boolean {
  const nearestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

export function isOnPier(layout: IslandLayout, x: number, y: number): boolean {
  return rectContains(layout.pier, x, y);
}

export function isInWater(layout: IslandLayout, x: number, y: number): boolean {
  return x < layout.water.w && !isOnPier(layout, x, y);
}

export function isWalkable(layout: IslandLayout, x: number, y: number, radius = 16): boolean {
  if (x < 28 || y < 36 || x > layout.mapWidth - 28 || y > layout.mapHeight - 32) return false;
  if (isInWater(layout, x, y)) return false;
  return !layout.colliders.some((rect) => circleHitsRect(x, y, radius, rect));
}

export function slideMove(
  layout: IslandLayout,
  x: number,
  y: number,
  nx: number,
  ny: number,
  radius = 16,
): { x: number; y: number } {
  if (isWalkable(layout, nx, ny, radius)) {
    return { x: nx, y: ny };
  }
  if (isWalkable(layout, nx, y, radius)) {
    return { x: nx, y };
  }
  if (isWalkable(layout, x, ny, radius)) {
    return { x, y: ny };
  }
  return { x, y };
}

export function shipRect(layout: IslandLayout): Rect {
  return { x: layout.ship.x - 42, y: layout.ship.y - 28, w: 84, h: 56 };
}
