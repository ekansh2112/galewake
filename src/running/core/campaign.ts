// Money, cargo, the shipyard and Captain Renn: everything that carries over between nights.
import { STRAIT } from "./nights.ts";
import { startVoyage, type Learned, type ShipFit, type Voyage } from "./voyage.ts";

export type CargoId = "medicine" | "crude" | "crates";
export type UpgradeId = "engine" | "tank" | "name";
export type Standing = "ask" | "cloud" | "ghost" | "hold";

export const DEBT = 320_000;
/** Each photo costs this share of the pay, up to PHOTO_LIMIT. */
export const PHOTO_CUT = 0.15;
const PHOTO_LIMIT = 0.6;
const CLEAN_BONUS = 0.15;

export const CARGO: Record<CargoId, { name: string; pay: number; note: string; news: string }> = {
  medicine: { name: "Insulin and antibiotics", pay: 18_000, note: "Poor pay. The fishing boats remember who helped, and will hide you from now on.", news: "Clinic in Port Sel reopens after eleven weeks. Nobody will say how." },
  crude: { name: "Crude oil, no papers", pay: 42_000, note: "The usual. Somebody’s lights stay on.", news: "Fuel prices steady despite blockade. Inspectors call it “a mystery”." },
  crates: { name: "Sealed crates, don’t ask", pay: 62_000, note: "An extra patrol tonight and tomorrow. Bribes cost double.", news: "Shelling heard north of Port Sel. New weapons, officials say." },
};
export const YARD: Record<UpgradeId, { name: string; cost: number; up: string; down: string }> = {
  engine: { name: "Bigger engine", cost: 30_000, up: "20% faster, enough to outrun a patrol.", down: "Louder. Patrols notice you from farther away." },
  tank: { name: "Hidden tank", cost: 26_000, up: "Once a night, let them search. They’ll find nothing.", down: "Less room. Cargo pays 12% less." },
  name: { name: "New name, new flag", cost: 15_000, up: "Captain Renn loses your file and has to start again.", down: "You can only hope she doesn’t recognise the hull." },
};

export interface Result { cargo: CargoId; seized: boolean; paid: number; photos: number }
export interface Campaign {
  night: number;
  money: number;
  log: Result[];
  engine: boolean;
  tank: boolean;
  fleets: number;
  learned: Learned;
  habits: { cloud: number; ghost: number };
  /** Excuses Renn has already heard. */
  heard: { radio: boolean; weather: boolean };
  standing: Standing;
}

export const newCampaign = (): Campaign => ({
  night: 0, money: 0, log: [], engine: false, tank: false, fleets: 0,
  learned: { ghost: false, cloud: false, exitX: null }, habits: { cloud: 0, ghost: 0 }, heard: { radio: false, weather: false }, standing: "ask",
});

const last = (c: Campaign): Result | undefined => c.log[c.log.length - 1];
export const payFor = (c: Campaign, cargo: CargoId): number =>
  Math.round((CARGO[cargo].pay * (last(c)?.cargo === cargo && !last(c)!.seized ? 0.75 : 1) * (c.tank ? 0.88 : 1)) / 100) * 100;
export const fitOf = (c: Campaign): ShipFit => ({ speed: c.engine ? 1.22 : 1, loud: c.engine ? 1.2 : 1 });

export function sail(c: Campaign, cargo: CargoId): Voyage {
  return startVoyage({
    night: STRAIT[c.night]!,
    learned: { ...c.learned },
    fit: fitOf(c),
    fleets: Math.min(3, c.fleets),
    extraPatrols: (cargo === "crates" ? 1 : 0) + (last(c)?.cargo === "crates" ? 1 : 0),
  });
}

export function buy(c: Campaign, id: UpgradeId): boolean {
  const { cost } = YARD[id];
  if (c.money < cost || (id !== "name" && c[id])) return false;
  c.money -= cost;
  if (id === "name") {
    c.learned = { ghost: false, cloud: false, exitX: null };
    c.habits = { cloud: 0, ghost: 0 };
    c.heard = { radio: false, weather: false };
  } else c[id] = true;
  return true;
}

export interface Ending { cargo: CargoId; seized: boolean; pay: number; photos: number; heat: number; cloudsUsed: number; ghostsUsed: number; exitX: number | null }
export interface Morning { paid: number; bonus: number; cut: number; lesson: "first" | "ghost" | "cloud" | "again" | null }

/** Settles the night and lets Renn learn at most one thing. */
export function finishNight(c: Campaign, e: Ending): Morning {
  const clean = !e.seized && e.photos === 0 && e.heat < 40;
  const bonus = clean ? Math.round(e.pay * CLEAN_BONUS) : 0;
  const cut = e.seized ? 0 : Math.round(e.pay * Math.min(PHOTO_LIMIT, e.photos * PHOTO_CUT));
  const paid = e.seized ? 0 : e.pay + bonus - cut;
  c.money += paid;
  c.log.push({ cargo: e.cargo, seized: e.seized, paid, photos: e.photos });
  if (!e.seized && e.cargo === "medicine") c.fleets += 1;
  c.habits.cloud += e.cloudsUsed;
  c.habits.ghost += e.ghostsUsed;
  if (e.exitX !== null) c.learned.exitX = e.exitX;
  const next = STRAIT[c.night + 1];
  let lesson: Morning["lesson"] = null;
  if (next?.renn) {
    if (!STRAIT[c.night]!.renn) lesson = "first";
    else if (c.habits.ghost >= 2 && !c.learned.ghost) {
      c.learned.ghost = true;
      lesson = "ghost";
    } else if (c.habits.cloud >= 3 && !c.learned.cloud) {
      c.learned.cloud = true;
      lesson = "cloud";
    } else lesson = "again";
  }
  c.night += 1;
  return { paid, bonus, cut, lesson };
}
