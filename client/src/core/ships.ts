export type ShipClassId = "sloop" | "brig" | "frigate";

export interface ShipClassDef {
  id: ShipClassId;
  name: string;
  cost: number;
  hearts: number;
  volley: number;
  volleySpread: number;
  turnRate: number;
  dashCooldownMs: number;
  blurb: string;
  sail: string;
  trim: string;
}

export const SHIP_CLASSES: Record<ShipClassId, ShipClassDef> = {
  sloop: {
    id: "sloop",
    name: "Swift Sloop",
    cost: 0,
    hearts: 0,
    volley: 3,
    volleySpread: 2.1,
    turnRate: 11.6,
    dashCooldownMs: 3500,
    blurb: "Fast turn rate, quick dash, nimble single broadside.",
    sail: "#f8fbff",
    trim: "#d6b15a",
  },
  brig: {
    id: "brig",
    name: "Corsair Brig",
    cost: 500,
    hearts: 1,
    volley: 4,
    volleySpread: 2.8,
    turnRate: 9.8,
    dashCooldownMs: 3200,
    blurb: "Wider twin-barrel broadside, +1 max heart, crimson-striped sails.",
    sail: "#fecaca",
    trim: "#b91c1c",
  },
  frigate: {
    id: "frigate",
    name: "Galewind Frigate",
    cost: 1200,
    hearts: 2,
    volley: 6,
    volleySpread: 2.4,
    turnRate: 8.4,
    dashCooldownMs: 3800,
    blurb: "Triple broadside salvo, +2 max hearts, golden prow and teal flagship sails.",
    sail: "#134e4a",
    trim: "#f5b73b",
  },
};

export const SHIP_ORDER: ShipClassId[] = ["sloop", "brig", "frigate"];

export function shipClassById(id: string | undefined | null): ShipClassDef {
  if (id === "brig" || id === "frigate" || id === "sloop") return SHIP_CLASSES[id];
  return SHIP_CLASSES.sloop;
}

export function defaultUnlockedShips(): ShipClassId[] {
  return ["sloop"];
}

export function canUnlockShip(id: ShipClassId, bankedGold: number, unlocked: ShipClassId[]): boolean {
  if (unlocked.includes(id)) return false;
  return bankedGold >= SHIP_CLASSES[id].cost;
}

export function unlockShip(
  id: ShipClassId,
  bankedGold: number,
  unlocked: ShipClassId[],
): { unlocked: ShipClassId[]; bankedGold: number; spent: number } | null {
  if (!canUnlockShip(id, bankedGold, unlocked)) return null;
  const cost = SHIP_CLASSES[id].cost;
  return { unlocked: [...unlocked, id], bankedGold: bankedGold - cost, spent: cost };
}

export function classVolleyCount(ship: ShipClassId, perkBonus: boolean): number {
  return SHIP_CLASSES[ship].volley + (perkBonus ? 1 : 0);
}
