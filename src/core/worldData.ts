import type {
  BossDef,
  IslandDef,
  IslandId,
  BossId,
  WorldDef,
} from "./types";
import { WORLD_HEIGHT, WORLD_WIDTH } from "./types";

export const ISLANDS: IslandDef[] = [
  {
    id: "lantern-quay",
    name: "Lantern Quay",
    tier: 1,
    biome: "lantern-harbor",
    position: { x: 1180, y: 4920 },
    radius: 220,
    dockingRadius: 96,
    bossId: "harbor-reeve",
    blurb: "A lantern-lit starter harbor where the first pennant of the Armada still flies.",
    lootTable: [
      { id: "lq-crate", name: "Quay Crate", gold: 18, weight: 50, kind: "gold" },
      { id: "lq-oil", name: "Lantern Oil", gold: 8, weight: 30, kind: "material" },
      { id: "lq-heart", name: "Harbor Poultice", gold: 0, weight: 12, kind: "heart" },
      { id: "lq-bottle", name: "Rumor Bottle", gold: 0, weight: 8, kind: "rumor" },
    ],
    choices: [
      {
        id: "lq-rebuild",
        npcName: "Dockmother Sera",
        prompt: "The quay needs timber after the last Armada levy.",
        options: [
          {
            id: "aid",
            label: "Fund the rebuild",
            stance: "aid",
            heatDelta: -1,
            goldDelta: -30,
            faction: "townsfolk",
          },
          {
            id: "smuggle",
            label: "Smuggle the levy crates",
            stance: "smuggle",
            heatDelta: 1,
            goldDelta: 55,
            faction: "corsairs",
          },
          {
            id: "broker",
            label: "Sell a quiet ledger",
            stance: "broker",
            heatDelta: 0,
            goldDelta: 25,
            faction: "brokers",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-lq-cinder-flare",
        source: "whisper",
        islandId: "lantern-quay",
        targetId: "cinder-shoals-danger",
        needle: "crimson",
        text: "The Kiln still coughs fire west of the glasswater.",
      },
    ],
    targets: [
      {
        id: "lantern-quay-trade",
        kind: "trade",
        needle: "gold",
        name: "Lantern Trade Bell",
        position: { x: 1180, y: 4860 },
        islandId: "lantern-quay",
      },
      {
        id: "lantern-quay-danger",
        kind: "danger",
        needle: "crimson",
        name: "Harbor Reeve Flare",
        position: { x: 1260, y: 4980 },
        islandId: "lantern-quay",
      },
      {
        id: "lantern-quay-relic",
        kind: "relic",
        needle: "cyan",
        name: "Quay Relic Hum",
        position: { x: 1100, y: 5000 },
        islandId: "lantern-quay",
      },
    ],
  },
  {
    id: "cinder-shoals",
    name: "Cinder Shoals",
    tier: 1,
    biome: "cinder-volcanic",
    position: { x: 2460, y: 3680 },
    radius: 240,
    dockingRadius: 88,
    bossId: "kiln-colossus",
    blurb: "Black sand, kiln-smoke, and a colossus that walks the lava shelves.",
    lootTable: [
      { id: "cs-slag", name: "Cinder Slag", gold: 22, weight: 45, kind: "material" },
      { id: "cs-crate", name: "Ash Crate", gold: 28, weight: 35, kind: "gold" },
      { id: "cs-heart", name: "Ember Salve", gold: 0, weight: 12, kind: "heart" },
      { id: "cs-bottle", name: "Rumor Bottle", gold: 0, weight: 8, kind: "rumor" },
    ],
    choices: [
      {
        id: "cs-kilnworkers",
        npcName: "Kilnwright Oren",
        prompt: "The Armada wants the kiln output. The workers want wages.",
        options: [
          {
            id: "aid",
            label: "Pay the kiln crew",
            stance: "aid",
            heatDelta: -1,
            goldDelta: -40,
            faction: "townsfolk",
          },
          {
            id: "raid",
            label: "Raid the Armada barge",
            stance: "raid",
            heatDelta: 1,
            goldDelta: 70,
            faction: "corsairs",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-cs-bell-trade",
        source: "bottle",
        islandId: "cinder-shoals",
        targetId: "bellmarket-trade",
        needle: "gold",
        text: "Bellmarket still rings for honest coin, if you can find the channel.",
      },
    ],
    targets: [
      {
        id: "cinder-shoals-trade",
        kind: "trade",
        needle: "gold",
        name: "Shoals Trade Bell",
        position: { x: 2460, y: 3600 },
        islandId: "cinder-shoals",
      },
      {
        id: "cinder-shoals-danger",
        kind: "danger",
        needle: "crimson",
        name: "Kiln Danger Flare",
        position: { x: 2540, y: 3740 },
        islandId: "cinder-shoals",
      },
      {
        id: "cinder-shoals-relic",
        kind: "relic",
        needle: "cyan",
        name: "Obsidian Relic Hum",
        position: { x: 2380, y: 3760 },
        islandId: "cinder-shoals",
      },
    ],
  },
  {
    id: "bellmarket",
    name: "Bellmarket",
    tier: 2,
    biome: "bell-market",
    position: { x: 3720, y: 4280 },
    radius: 260,
    dockingRadius: 110,
    bossId: "bellwarden",
    blurb: "A floating bazaar whose great bell is both welcome and warning.",
    lootTable: [
      { id: "bm-silk", name: "Market Silk", gold: 34, weight: 40, kind: "gold" },
      { id: "bm-spice", name: "Wake Spice", gold: 26, weight: 35, kind: "material" },
      { id: "bm-heart", name: "Bell Tonic", gold: 0, weight: 15, kind: "heart" },
      { id: "bm-bottle", name: "Rumor Bottle", gold: 0, weight: 10, kind: "rumor" },
    ],
    choices: [
      {
        id: "bm-tariff",
        npcName: "Broker Vex",
        prompt:
          "Armada tax boats dock at dusk. Burn their manifest for the smugglers, or tip off the town watch before the auction?",
        options: [
          {
            id: "aid",
            label: "Warn town watch",
            stance: "aid",
            heatDelta: -1,
            goldDelta: 80,
            faction: "townsfolk",
          },
          {
            id: "smuggle",
            label: "Take smuggler's cut",
            stance: "smuggle",
            heatDelta: 1,
            goldDelta: 250,
            faction: "corsairs",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-bm-glass-relic",
        source: "whisper",
        islandId: "bellmarket",
        targetId: "glassreef-relic",
        needle: "cyan",
        text: "Divers hear a cyan hum under Glassreef when the tide is thin.",
      },
    ],
    targets: [
      {
        id: "bellmarket-trade",
        kind: "trade",
        needle: "gold",
        name: "Bellmarket Trade Bell",
        position: { x: 3720, y: 4200 },
        islandId: "bellmarket",
      },
      {
        id: "bellmarket-danger",
        kind: "danger",
        needle: "crimson",
        name: "Bellwarden Flare",
        position: { x: 3820, y: 4360 },
        islandId: "bellmarket",
      },
      {
        id: "bellmarket-relic",
        kind: "relic",
        needle: "cyan",
        name: "Market Relic Hum",
        position: { x: 3620, y: 4360 },
        islandId: "bellmarket",
      },
    ],
  },
  {
    id: "glassreef",
    name: "Glassreef",
    tier: 2,
    biome: "glass-reef",
    position: { x: 1980, y: 1880 },
    radius: 250,
    dockingRadius: 92,
    bossId: "glass-tide-maw",
    blurb: "Knife-glass shallows where a tide-beast hunts by refraction.",
    lootTable: [
      { id: "gr-shard", name: "Glass Shard", gold: 30, weight: 42, kind: "material" },
      { id: "gr-pearl", name: "Reef Pearl", gold: 48, weight: 28, kind: "gold" },
      { id: "gr-heart", name: "Brine Wrap", gold: 0, weight: 18, kind: "heart" },
      { id: "gr-relic", name: "Tide Relic", gold: 0, weight: 12, kind: "relic" },
    ],
    choices: [
      {
        id: "gr-divers",
        npcName: "Diver Kell",
        prompt: "Armada nets are stripping the reef. The divers ask for cover.",
        options: [
          {
            id: "aid",
            label: "Guard the dive lines",
            stance: "aid",
            heatDelta: -1,
            goldDelta: -15,
            faction: "townsfolk",
          },
          {
            id: "raid",
            label: "Cut the Armada nets for loot",
            stance: "raid",
            heatDelta: 1,
            goldDelta: 75,
            faction: "corsairs",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-gr-mire-flare",
        source: "bottle",
        islandId: "glassreef",
        targetId: "mirelight-mangrove-danger",
        needle: "crimson",
        text: "A red hymn rises from Mirelight when the moon is drowned.",
      },
    ],
    targets: [
      {
        id: "glassreef-trade",
        kind: "trade",
        needle: "gold",
        name: "Glassreef Trade Bell",
        position: { x: 1980, y: 1800 },
        islandId: "glassreef",
      },
      {
        id: "glassreef-danger",
        kind: "danger",
        needle: "crimson",
        name: "Tide Maw Flare",
        position: { x: 2080, y: 1960 },
        islandId: "glassreef",
      },
      {
        id: "glassreef-relic",
        kind: "relic",
        needle: "cyan",
        name: "Glass Relic Hum",
        position: { x: 1880, y: 1960 },
        islandId: "glassreef",
      },
    ],
  },
  {
    id: "mirelight-mangrove",
    name: "Mirelight Mangrove",
    tier: 3,
    biome: "mire-mangrove",
    position: { x: 4480, y: 2740 },
    radius: 280,
    dockingRadius: 84,
    bossId: "mire-cantor",
    blurb: "Lantern-fungus roots and a cantor whose hymn pulls hulls under.",
    lootTable: [
      { id: "mm-resin", name: "Mire Resin", gold: 36, weight: 40, kind: "material" },
      { id: "mm-chest", name: "Root Chest", gold: 55, weight: 30, kind: "gold" },
      { id: "mm-heart", name: "Marsh Draught", gold: 0, weight: 18, kind: "heart" },
      { id: "mm-bottle", name: "Rumor Bottle", gold: 0, weight: 12, kind: "rumor" },
    ],
    choices: [
      {
        id: "mm-villagers",
        npcName: "Root-speaker Nima",
        prompt: "The Cantor's hymn can be quieted, bargained with, or stolen.",
        options: [
          {
            id: "aid",
            label: "Help silence the hymn",
            stance: "aid",
            heatDelta: -1,
            goldDelta: -25,
            faction: "townsfolk",
          },
          {
            id: "smuggle",
            label: "Bottle the hymn for sale",
            stance: "smuggle",
            heatDelta: 1,
            goldDelta: 90,
            faction: "corsairs",
          },
          {
            id: "broker",
            label: "Trade a cease-hymn pact",
            stance: "broker",
            heatDelta: 0,
            goldDelta: 40,
            faction: "brokers",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-mm-spire-flare",
        source: "whisper",
        islandId: "mirelight-mangrove",
        targetId: "iron-spire-danger",
        needle: "crimson",
        text: "Admiral Veyra drills the Iron Spire fleet at dusk.",
      },
    ],
    targets: [
      {
        id: "mirelight-mangrove-trade",
        kind: "trade",
        needle: "gold",
        name: "Mangrove Trade Bell",
        position: { x: 4480, y: 2660 },
        islandId: "mirelight-mangrove",
      },
      {
        id: "mirelight-mangrove-danger",
        kind: "danger",
        needle: "crimson",
        name: "Cantor Danger Flare",
        position: { x: 4580, y: 2820 },
        islandId: "mirelight-mangrove",
      },
      {
        id: "mirelight-mangrove-relic",
        kind: "relic",
        needle: "cyan",
        name: "Mire Relic Hum",
        position: { x: 4380, y: 2820 },
        islandId: "mirelight-mangrove",
      },
    ],
  },
  {
    id: "iron-spire",
    name: "Iron Spire",
    tier: 3,
    biome: "iron-citadel",
    position: { x: 5280, y: 1320 },
    radius: 300,
    dockingRadius: 120,
    bossId: "admiral-veyra",
    blurb: "The Armada citadel. Defeat Admiral Veyra and the Wake chooses an ending.",
    lootTable: [
      { id: "is-plate", name: "Spire Plate", gold: 40, weight: 38, kind: "material" },
      { id: "is-chest", name: "Armada Chest", gold: 90, weight: 32, kind: "gold" },
      { id: "is-heart", name: "Officer Kit", gold: 0, weight: 15, kind: "heart" },
      { id: "is-relic", name: "Pennant Relic", gold: 0, weight: 15, kind: "relic" },
    ],
    choices: [
      {
        id: "is-garrison",
        npcName: "Defector Hale",
        prompt: "The garrison will turn if you pick a banner.",
        options: [
          {
            id: "aid",
            label: "Raise the townsfolk banner",
            stance: "aid",
            heatDelta: -1,
            goldDelta: 0,
            faction: "townsfolk",
          },
          {
            id: "raid",
            label: "Raise the corsair pennant",
            stance: "raid",
            heatDelta: 1,
            goldDelta: 60,
            faction: "corsairs",
          },
          {
            id: "broker",
            label: "Sell out the garrison",
            stance: "broker",
            heatDelta: 0,
            goldDelta: 100,
            faction: "brokers",
          },
        ],
      },
    ],
    rumors: [
      {
        id: "rumor-is-spire-relic",
        source: "bottle",
        islandId: "iron-spire",
        targetId: "iron-spire-relic",
        needle: "cyan",
        text: "The Spire vault hums cyan beneath the admiral's chart room.",
      },
    ],
    targets: [
      {
        id: "iron-spire-trade",
        kind: "trade",
        needle: "gold",
        name: "Spire Trade Bell",
        position: { x: 5280, y: 1240 },
        islandId: "iron-spire",
      },
      {
        id: "iron-spire-danger",
        kind: "danger",
        needle: "crimson",
        name: "Veyra Danger Flare",
        position: { x: 5380, y: 1400 },
        islandId: "iron-spire",
      },
      {
        id: "iron-spire-relic",
        kind: "relic",
        needle: "cyan",
        name: "Spire Relic Hum",
        position: { x: 5180, y: 1400 },
        islandId: "iron-spire",
      },
    ],
  },
];

function phases(
  names: [string, string, string],
  patterns: [string[], string[], string[]],
): BossDef["phases"] {
  return [
    { index: 0, name: names[0], hpThreshold: 1, attackPatternIds: patterns[0] },
    { index: 1, name: names[1], hpThreshold: 0.66, attackPatternIds: patterns[1] },
    { index: 2, name: names[2], hpThreshold: 0.33, attackPatternIds: patterns[2] },
  ];
}

export const BOSSES: BossDef[] = [
  {
    id: "harbor-reeve",
    name: "Harbor Reeve",
    islandId: "lantern-quay",
    maxHp: 120,
    position: { x: 1260, y: 4980 },
    phases: [
      { index: 0, name: "Levy Stance", hpThreshold: 1, attackPatternIds: ["cutlass-arc", "chain-sweep"] },
      { index: 1, name: "Chain Sweep", hpThreshold: 0.5, attackPatternIds: ["cutlass-arc", "chain-sweep"] },
      { index: 2, name: "Pennant Fury", hpThreshold: 0.25, attackPatternIds: ["chain-sweep", "pennant-slam"] },
    ],
    attacks: [
      { id: "cutlass-arc", name: "Cutlass Arc", damage: 8, telegraphMs: 520, cooldownMs: 1400, range: 70, knockback: 18 },
      { id: "chain-sweep", name: "Chain Sweep", damage: 12, telegraphMs: 700, cooldownMs: 2100, range: 110, knockback: 28 },
      { id: "pennant-slam", name: "Pennant Slam", damage: 16, telegraphMs: 860, cooldownMs: 2600, range: 90, knockback: 36 },
    ],
    rewards: { gold: 80, echoArtId: "tempest-blade", claimsDock: true },
  },
  {
    id: "kiln-colossus",
    name: "Kiln Colossus",
    islandId: "cinder-shoals",
    maxHp: 160,
    position: { x: 2540, y: 3740 },
    phases: phases(
      ["Slag Walk", "Kiln Vent", "Meltdown"],
      [["slag-fist"], ["slag-fist", "kiln-vent"], ["kiln-vent", "meltdown-stomp"]],
    ),
    attacks: [
      { id: "slag-fist", name: "Slag Fist", damage: 12, telegraphMs: 640, cooldownMs: 1600, range: 80, knockback: 26 },
      { id: "kiln-vent", name: "Kiln Vent", damage: 14, telegraphMs: 780, cooldownMs: 2200, range: 140, knockback: 20 },
      { id: "meltdown-stomp", name: "Meltdown Stomp", damage: 20, telegraphMs: 920, cooldownMs: 2800, range: 100, knockback: 42 },
    ],
    rewards: { gold: 110, echoArtId: "cinderwake", claimsDock: true },
  },
  {
    id: "bellwarden",
    name: "The Bellwarden",
    islandId: "bellmarket",
    maxHp: 180,
    position: { x: 3820, y: 4360 },
    phases: phases(
      ["Toll Guard", "Resonance", "Deafening Peal"],
      [["halberd-toll"], ["halberd-toll", "resonance-ring"], ["resonance-ring", "deafening-peal"]],
    ),
    attacks: [
      { id: "halberd-toll", name: "Halberd Toll", damage: 13, telegraphMs: 600, cooldownMs: 1500, range: 95, knockback: 24 },
      { id: "resonance-ring", name: "Resonance Ring", damage: 15, telegraphMs: 740, cooldownMs: 2000, range: 160, knockback: 16 },
      { id: "deafening-peal", name: "Deafening Peal", damage: 22, telegraphMs: 980, cooldownMs: 3000, range: 180, knockback: 30 },
    ],
    rewards: { gold: 140, rumorId: "rumor-bm-glass-relic", claimsDock: true },
  },
  {
    id: "glass-tide-maw",
    name: "Glass Tide Maw",
    islandId: "glassreef",
    maxHp: 210,
    position: { x: 2080, y: 1960 },
    phases: phases(
      ["Refract", "Undertow", "Shatter Tide"],
      [["glass-bite"], ["glass-bite", "undertow"], ["undertow", "shatter-tide"]],
    ),
    attacks: [
      { id: "glass-bite", name: "Glass Bite", damage: 14, telegraphMs: 560, cooldownMs: 1450, range: 85, knockback: 22 },
      { id: "undertow", name: "Undertow", damage: 16, telegraphMs: 800, cooldownMs: 2300, range: 150, knockback: 34 },
      { id: "shatter-tide", name: "Shatter Tide", damage: 24, telegraphMs: 1000, cooldownMs: 3100, range: 170, knockback: 40 },
    ],
    rewards: { gold: 160, echoArtId: "tidebreaker", claimsDock: true },
  },
  {
    id: "mire-cantor",
    name: "The Mire Cantor",
    islandId: "mirelight-mangrove",
    maxHp: 240,
    position: { x: 4580, y: 2820 },
    phases: phases(
      ["Hymn", "Root Choir", "Drowning Verse"],
      [["hymn-bolt"], ["hymn-bolt", "root-choir"], ["root-choir", "drowning-verse"]],
    ),
    attacks: [
      { id: "hymn-bolt", name: "Hymn Bolt", damage: 15, telegraphMs: 620, cooldownMs: 1550, range: 150, knockback: 14 },
      { id: "root-choir", name: "Root Choir", damage: 18, telegraphMs: 840, cooldownMs: 2400, range: 120, knockback: 28 },
      { id: "drowning-verse", name: "Drowning Verse", damage: 26, telegraphMs: 1040, cooldownMs: 3200, range: 190, knockback: 22 },
    ],
    rewards: { gold: 190, echoArtId: "ash-shadow", claimsDock: true },
  },
  {
    id: "admiral-veyra",
    name: "Admiral Veyra",
    islandId: "iron-spire",
    maxHp: 310,
    position: { x: 5380, y: 1400 },
    phases: phases(
      ["Fleet Drill", "Iron Broadside", "Last Pennant"],
      [["rapier-line"], ["rapier-line", "iron-broadside"], ["iron-broadside", "last-pennant"]],
    ),
    attacks: [
      { id: "rapier-line", name: "Rapier Line", damage: 18, telegraphMs: 500, cooldownMs: 1300, range: 90, knockback: 20 },
      { id: "iron-broadside", name: "Iron Broadside", damage: 22, telegraphMs: 760, cooldownMs: 2100, range: 200, knockback: 32 },
      { id: "last-pennant", name: "Last Pennant", damage: 30, telegraphMs: 1100, cooldownMs: 3400, range: 160, knockback: 44 },
    ],
    rewards: { gold: 300, rumorId: "rumor-is-spire-relic", claimsDock: true },
  },
];

export const WORLD: WorldDef = {
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  islands: ISLANDS,
  bosses: BOSSES,
};

export function getIsland(id: IslandId): IslandDef {
  const island = ISLANDS.find((entry) => entry.id === id);
  if (!island) {
    throw new Error(`Unknown island: ${id}`);
  }
  return island;
}

export function getBoss(id: BossId): BossDef {
  const boss = BOSSES.find((entry) => entry.id === id);
  if (!boss) {
    throw new Error(`Unknown boss: ${id}`);
  }
  return boss;
}

export function getBossForIsland(islandId: IslandId): BossDef {
  return getBoss(getIsland(islandId).bossId);
}

export function allTargets() {
  return ISLANDS.flatMap((island) => island.targets);
}

export function allRumors() {
  return ISLANDS.flatMap((island) => island.rumors);
}

export function allChoices() {
  return ISLANDS.flatMap((island) => island.choices);
}

export function islandAt(x: number, y: number): IslandDef | undefined {
  return ISLANDS.find((island) => {
    const dx = island.position.x - x;
    const dy = island.position.y - y;
    return dx * dx + dy * dy <= island.radius * island.radius;
  });
}

/** Where a ship ties up: just off the tip of the island's south pier. */
export function dockPoint(island: IslandDef): { x: number; y: number } {
  return { x: island.position.x, y: island.position.y + Math.round(island.radius * 0.62) };
}

export function dockableIslandAt(x: number, y: number): IslandDef | undefined {
  return ISLANDS.find((island) => {
    const dock = dockPoint(island);
    const dx = dock.x - x;
    const dy = dock.y - y;
    return dx * dx + dy * dy <= island.dockingRadius * island.dockingRadius;
  });
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}
