// Money, cargo, the shipyard, the crew and Captain Renn: everything that carries over between nights.
import { NIGHTS } from "./nights.ts";
import type { Night } from "./nights.ts";
import { ORDER } from "./seas.ts";
import type { SeaId } from "./sea.ts";
import { startVoyage, type Learned, type ShipFit, type Voyage } from "./voyage.ts";

export type CargoId = "medicine" | "crude" | "crates" | "grain" | "parts" | "people" | "cash" | "empty";
export type FittingId = "engine" | "tank" | "quiet" | "paint" | "spare" | "radio" | "papers" | "icehull" | "flat" | "hold" | "barrels";
export type UpgradeId = FittingId | "name";
export type CrewId = "ines" | "bako" | "lune" | "tam";
export type Standing = "ask" | "cloud" | "ghost" | "hold";
export type Ease = "calm" | "fair" | "hard";

/** What the bank wants at the end of each sea. */
export const DUE: Record<SeaId, number> = { strait: 230_000, shallows: 230_000, ice: 200_000, ring: 270_000 };
export const SLOTS = 4;
/** This many photos prove it was you: they wait at the dock and take the cargo. Each one before that costs its share of the pay. */
export const photoLimit = (c: Campaign): number => (c.ease === "calm" ? 3 : 2);
/** How often the cargo can be seized in one sea before the Navy keeps the ship too. */
export const strikeLimit = (c: Campaign): number => ({ calm: 5, fair: 3, hard: 2 })[c.ease];
/** Renn's file: every photo of the ship, kept from night to night. Patrols know you from farther off, and at PATROL an extra one comes looking. */
export const FILE = { max: 6, patrol: 4 } as const;
/** How much farther off patrols notice you because of the file, as a share. */
export const known = (c: Campaign): number => Math.min(FILE.max, c.file) * (c.ease === "calm" ? 0.03 : 0.06);
/** How many times the mate will help with the chart in one night. */
export const hintsFor = (c: Campaign): number => ({ calm: Infinity, fair: 2, hard: 1 })[c.ease];
const CLEAN_BONUS = 0.15;
const LATE_FEE = 1.2;

export const CARGO: Record<CargoId, { name: string; pay: number; note: string }> = {
  medicine: { name: "Insulin and antibiotics", pay: 18_000, note: "Poor pay. The fishing boats remember who helped, and will hide you from now on." },
  crude: { name: "Crude oil, no papers", pay: 42_000, note: "The usual. Somebody’s lights stay on." },
  crates: { name: "Sealed crates, don’t ask", pay: 62_000, note: "An extra patrol tonight and tomorrow. Bribes cost double." },
  grain: { name: "Grain", pay: 32_000, note: "Heavy. The ship is 10% slower tonight. Port Sel eats." },
  parts: { name: "Machine parts", pay: 37_000, note: "Pumps, they say. Nobody looks twice at pumps." },
  people: { name: "Eleven people", pay: 24_000, note: "They’ve paid everything they have. If you’re boarded, you can’t talk your way out with the weather." },
  cash: { name: "A suitcase", pay: 54_000, note: "Small, and everybody wants it. A bribe costs half your pay." },
  empty: { name: "Nothing at all", pay: 15_000, note: "Be seen, so that another ship isn’t. An extra patrol, but photos cost you nothing." },
};
export const YARD: Record<UpgradeId, { name: string; cost: number; up: string; down: string }> = {
  engine: { name: "Bigger engine", cost: 30_000, up: "20% faster, enough to outrun a patrol.", down: "Louder. Patrols notice you from farther away." },
  tank: { name: "Hidden tank", cost: 26_000, up: "Once a night, let them search. They’ll find nothing.", down: "Less room. Cargo pays 12% less." },
  quiet: { name: "Rubber engine mounts", cost: 24_000, up: "Patrols notice you from 15% less far.", down: "The ship is 7% slower." },
  paint: { name: "Black paint", cost: 20_000, up: "Patrols notice you from 12% less far.", down: "It looks guilty. Heat fades more slowly." },
  spare: { name: "Second transmitter", cost: 28_000, up: "A new ghost is ready in half the time.", down: "Heavy. The ship is 4% slower." },
  radio: { name: "Weather radio", cost: 14_000, up: "The wind never surprises you.", down: "It also tells you things you’d rather not know." },
  papers: { name: "Forged logbook", cost: 22_000, up: "“The radio is broken” works even when they have photos.", down: "Never on Captain Renn." },
  icehull: { name: "Ice hull", cost: 32_000, up: "Full speed through ice, and no broken track behind you.", down: "The ship is 5% slower everywhere else." },
  flat: { name: "Flat bottom", cost: 27_000, up: "Sandbanks can’t touch you, wet or dry.", down: "Shallow hold. Cargo pays 10% less." },
  hold: { name: "Bigger hold", cost: 34_000, up: "Cargo pays 20% more.", down: "The ship is 8% slower." },
  barrels: { name: "Empty barrels", cost: 12_000, up: "You look like a wreck. Heat fades twice as fast.", down: "You look like a wreck. The broker takes 3%." },
  name: { name: "New name, new flag", cost: 15_000, up: "Captain Renn loses your file and has to start again.", down: "You can only hope she doesn’t recognise the hull." },
};
export const CREW: Record<CrewId, { name: string; job: string; gift: string }> = {
  ines: { name: "Ines", job: "radio", gift: "Your ghosts last four seconds longer." },
  bako: { name: "Bako", job: "engineer", gift: "Engine trouble fixes itself." },
  lune: { name: "Lune", job: "papers", gift: "Once a night, her papers satisfy a boarding party." },
  tam: { name: "Tam", job: "lookout", gift: "No patrol on your chart is only “last seen”." },
};
/** How each of them feels about a cargo. Below LEAVES they go ashore for good. */
const FEELING: Record<CrewId, Partial<Record<CargoId, number>>> = {
  ines: { medicine: 1, grain: 1, people: 1, crates: -2 },
  bako: { parts: 1, crude: 1, crates: -1, empty: -1 },
  lune: { cash: 2, crates: 1, medicine: 0, people: -1 },
  tam: { people: 2, medicine: 1, crates: -2, cash: -1 },
};
const LEAVES = -4;

export interface Result { sea: SeaId; cargo: CargoId; seized: boolean; paid: number; photos: number }
/** Help or trouble from port that lasts one night. */
export interface Favour {
  text: string;
  /** More fishing boats, and how far off you're noticed, and what the cargo pays. */
  boats?: number;
  loud?: number;
  pay?: number;
  /** Every patrol is on the chart. */
  lookout?: boolean;
  /** Nothing unexpected happens. */
  calm?: boolean;
}
export interface Campaign {
  /** Saves from before the other seas have no version and start again. */
  version: 2;
  sea: SeaId;
  night: number;
  money: number;
  /** Owed on top of this sea's payment, from last time. */
  overdue: number;
  /** The bank is already waiting for last time's money. */
  late: boolean;
  log: Result[];
  fittings: FittingId[];
  crew: Partial<Record<CrewId, number>>;
  left: CrewId[];
  sel: number;
  broker: number;
  navy: number;
  fleets: number;
  learned: Learned;
  habits: { cloud: number; ghost: number };
  /** Excuses Renn has already heard. */
  heard: { radio: boolean; weather: boolean };
  standing: Standing;
  ease: Ease;
  tonight: Favour | null;
  /** Photos in Renn's file, and cargoes seized in this sea. */
  file: number;
  strikes: number;
  /** Port scenes already played. */
  scenes: string[];
  /** The ship's log: what you read each morning, to read again. */
  diary: Array<{ night: string; news: string; renn: string }>;
}

export const newCampaign = (ease: Ease = "fair"): Campaign => ({
  version: 2, sea: "strait", night: 0, money: 0, overdue: 0, late: false, log: [], fittings: [], crew: {}, left: [], sel: 0, broker: 0, navy: 0, fleets: 0,
  learned: { ghost: false, cloud: false, exitX: null }, habits: { cloud: 0, ghost: 0 }, heard: { radio: false, weather: false }, standing: "ask", ease, tonight: null, file: 0, strikes: 0, scenes: [], diary: [],
});

export const nightOf = (c: Campaign): Night => NIGHTS[c.sea][c.night]!;
export const nightNumber = (c: Campaign): number => ORDER.indexOf(c.sea) * 8 + c.night + 1;
export const dueOf = (c: Campaign): number => DUE[c.sea] + c.overdue;
const last = (c: Campaign): Result | undefined => c.log[c.log.length - 1];
const has = (c: Campaign, id: FittingId): boolean => c.fittings.includes(id);

/** How much each side must trust you before it helps every night. */
export const TRUST = { sel: 4, broker: 4, navy: 3 } as const;
/** Where you stand with the three sides, and what that does for you. */
export function sides(c: Campaign): Array<{ name: string; text: string }> {
  return [
    { name: "Port Sel", text: c.sel >= TRUST.sel ? "trusts you. Extra fishing boats hide you every night." : c.sel >= 1 ? "has heard good things about you." : c.sel <= -2 ? "blames you." : "doesn’t know you." },
    { name: "The broker", text: c.broker >= TRUST.broker ? "trusts you. Cargo pays 10% more." : c.broker >= 1 ? "likes doing business with you." : c.broker <= -2 ? "has gone cold. Cargo pays 10% less." : "is waiting to see." },
    { name: "The Navy", text: c.navy >= TRUST.navy ? "has a friend of yours in it. Every patrol is on your chart." : c.navy >= 1 ? "has somebody who wonders about you." : "wants you caught." },
  ];
}

/** What a choice in port changed, in words, by comparing before and after. */
export function changes(a: Campaign, b: Campaign): string[] {
  const out: string[] = [];
  const cash = (v: number): string => `$${Math.abs(v).toLocaleString("en-US")}`;
  for (const id of Object.keys(CREW) as CrewId[]) {
    const was = a.crew[id];
    const is = b.crew[id];
    if (was === undefined && is !== undefined) out.push(`${CREW[id].name} joins the crew. ${CREW[id].gift}`);
    else if (was !== undefined && is !== undefined && is !== was) out.push(`${CREW[id].name} thinks ${is > was ? "better" : "worse"} of you.`);
  }
  if (b.sel !== a.sel) out.push(`Port Sel trusts you ${b.sel > a.sel ? "more" : "less"}.`);
  if (b.broker !== a.broker) out.push(`The broker trusts you ${b.broker > a.broker ? "more" : "less"}.`);
  if (b.navy !== a.navy) out.push("Someone in the Navy thinks better of you.");
  if (b.money !== a.money) out.push(b.money > a.money ? `You’re ${cash(b.money - a.money)} richer.` : `It cost you ${cash(b.money - a.money)}.`);
  if (b.overdue !== a.overdue) out.push(`The bank wants ${cash(b.overdue - a.overdue)} ${b.overdue > a.overdue ? "more" : "less"} at the end of this sea.`);
  if (a.learned.exitX !== null && b.learned.exitX === null) out.push("Captain Renn no longer knows where you leave the lane.");
  if (a.heard.radio && !b.heard.radio) out.push("Renn will believe “the radio is broken” once more.");
  if (b.tonight && b.tonight !== a.tonight) out.push(`Tonight: ${b.tonight.text}`);
  return out;
}

/** The broker offers three jobs a night. The first three nights keep it simple. */
export function offers(c: Campaign): CargoId[] {
  const n = nightNumber(c) - 1;
  if (n < 3) return ["medicine", "crude", "crates"];
  const kind: CargoId[] = ["medicine", "grain", "people"];
  const plain: CargoId[] = ["crude", "parts", "crude", "empty"];
  const dark: CargoId[] = ["crates", "cash"];
  return [kind[n % 3]!, plain[(n * 3 + 1) % 4]!, dark[(n >> 1) % 2]!];
}

export const payFor = (c: Campaign, cargo: CargoId): number => {
  const again = last(c)?.cargo === cargo && !last(c)!.seized ? 0.75 : 1;
  const room = (has(c, "tank") ? 0.88 : 1) * (has(c, "flat") ? 0.9 : 1) * (has(c, "hold") ? 1.2 : 1) * (has(c, "barrels") ? 0.97 : 1);
  const trust = cargo === "medicine" ? 1 : c.broker >= TRUST.broker ? 1.1 : c.broker <= -2 ? 0.9 : 1;
  const far = 1 + ORDER.indexOf(c.sea) * 0.08;
  return Math.round((CARGO[cargo].pay * again * room * trust * far * (c.tonight?.pay ?? 1)) / 100) * 100;
};
export const bribeShare = (cargo: CargoId): number => (cargo === "crates" ? 0.4 : cargo === "cash" ? 0.5 : 0.22);

export function fitOf(c: Campaign, cargo: CargoId = "crude"): ShipFit {
  const f = { speed: 1, loud: c.ease === "calm" ? 0.85 : c.ease === "hard" ? 1.1 : 1 };
  const make: Partial<Record<FittingId, readonly [number, number]>> = { engine: [1.22, 1.2], quiet: [0.93, 0.85], paint: [1, 0.88], spare: [0.96, 1], icehull: [0.95, 1], hold: [0.92, 1] };
  for (const id of c.fittings) {
    f.speed *= make[id]?.[0] ?? 1;
    f.loud *= make[id]?.[1] ?? 1;
  }
  if (cargo === "grain") f.speed *= 0.9;
  f.loud *= (c.tonight?.loud ?? 1) * (1 + known(c));
  return {
    ...f, ghostExtra: c.crew.ines === undefined ? 0 : 4, ghostRest: has(c, "spare") ? 0.5 : 1,
    cool: (has(c, "barrels") ? 2 : 1) * (has(c, "paint") ? 0.6 : 1), iceHull: has(c, "icehull"), shallowHull: has(c, "flat"),
  };
}

export function sail(c: Campaign, cargo: CargoId, night = nightOf(c)): Voyage {
  const v = startVoyage({
    night, learned: { ...c.learned }, fit: fitOf(c, cargo), fleets: Math.min(3, c.fleets + (c.sel >= TRUST.sel ? 1 : 0) + (c.tonight?.boats ?? 0)),
    lookout: c.crew.tam !== undefined || c.navy >= TRUST.navy || c.tonight?.lookout === true,
    extraPatrols: (cargo === "crates" || cargo === "empty" ? 1 : 0) + (last(c)?.cargo === "crates" && !last(c)!.seized ? 1 : 0) + (c.file >= FILE.patrol ? 1 : 0),
  });
  if (has(c, "radio")) v.surprises = v.surprises.filter((s) => s.kind !== "wind");
  if (c.tonight?.calm) v.surprises = [];
  return v;
}

/** What the yard has in, sea by sea. */
const STOCK: Record<SeaId, readonly FittingId[]> = {
  strait: ["engine", "tank", "quiet", "radio"],
  shallows: ["flat", "engine", "paint", "barrels"],
  ice: ["icehull", "spare", "papers", "tank"],
  ring: ["hold", "quiet", "spare", "engine"],
};
export const stock = (c: Campaign): UpgradeId[] => [...STOCK[c.sea].filter((id) => !has(c, id)), "name"];
export const canBuy = (c: Campaign, id: UpgradeId): boolean => c.money >= YARD[id].cost && (id === "name" || (!has(c, id) && c.fittings.length < SLOTS));
export function buy(c: Campaign, id: UpgradeId): boolean {
  if (!canBuy(c, id)) return false;
  c.money -= YARD[id].cost;
  if (id === "name") {
    c.file = 0;
    c.learned = { ghost: false, cloud: false, exitX: null };
    c.habits = { cloud: 0, ghost: 0 };
    c.heard = { radio: false, weather: false };
  } else c.fittings.push(id);
  return true;
}
/** Sell a fitting to free its slot, for half what it cost. */
export function strip(c: Campaign, id: FittingId): void {
  if (!has(c, id)) return;
  c.fittings = c.fittings.filter((f) => f !== id);
  c.money += YARD[id].cost / 2;
}

export interface Ending { cargo: CargoId; seized: boolean; pay: number; photos: number; heat: number; cloudsUsed: number; ghostsUsed: number; exitX: number | null; helped?: boolean; passed?: boolean }
export interface Morning { paid: number; bonus: number; cut: number; lesson: "first" | "ghost" | "cloud" | "again" | null; gone: CrewId[] }

/**
 * Settles the night: pay, feelings aboard, and at most one lesson for Renn. A seized cargo means the
 * night was lost: it has to be sailed again, and the Navy counts.
 */
export function finishNight(c: Campaign, e: Ending): Morning {
  if (e.seized) {
    c.strikes += 1;
    c.file += 1;
    c.broker -= 1;
    c.log.push({ sea: c.sea, cargo: e.cargo, seized: true, paid: 0, photos: e.photos });
    return { paid: 0, bonus: 0, cut: 0, lesson: null, gone: [] };
  }
  const clean = (e.photos === 0 || e.cargo === "empty") && e.heat < 40;
  const bonus = clean ? Math.round(e.pay * CLEAN_BONUS) : 0;
  c.file = e.cargo === "empty" ? c.file : Math.max(0, c.file + (e.photos || -1));
  const cut = e.cargo === "empty" ? 0 : Math.round((e.pay * Math.min(e.photos, photoLimit(c))) / photoLimit(c));
  const paid = e.pay + bonus - cut;
  const here = nightOf(c);
  c.money += paid;
  c.log.push({ sea: c.sea, cargo: e.cargo, seized: false, paid, photos: e.photos });
  if (e.cargo === "medicine") c.fleets += 1;
  c.sel += { medicine: 2, grain: 1, people: 2, crates: -1, crude: 0, parts: 0, cash: 0, empty: 0 }[e.cargo];
  c.broker += { medicine: 0, grain: 0, people: 0, crates: 1, crude: 0, parts: 0, cash: 1, empty: 1 }[e.cargo];
  const mood = (id: CrewId, by: number): void => {
    if (c.crew[id] !== undefined) c.crew[id] += by;
  };
  for (const id of Object.keys(CREW) as CrewId[]) mood(id, FEELING[id][e.cargo] ?? 0);
  if (e.helped) {
    c.sel += 1;
    for (const id of ["ines", "tam", "bako"] as const) mood(id, 1);
  }
  if (e.passed) for (const id of ["ines", "tam"] as const) mood(id, -1);
  const gone = (Object.keys(CREW) as CrewId[]).filter((id) => (c.crew[id] ?? 0) <= LEAVES);
  for (const id of gone) {
    delete c.crew[id];
    c.left.push(id);
  }

  c.habits.cloud += e.cloudsUsed;
  c.habits.ghost += e.ghostsUsed;
  if (e.exitX !== null) c.learned.exitX = e.exitX;
  const next = NIGHTS[c.sea][c.night + 1];
  let lesson: Morning["lesson"] = null;
  if (next?.renn) {
    if (!here.renn && c.sea === "strait") lesson = "first";
    else if (c.habits.ghost >= 2 && !c.learned.ghost) {
      c.learned.ghost = true;
      lesson = "ghost";
    } else if (c.habits.cloud >= 3 && !c.learned.cloud) {
      c.learned.cloud = true;
      lesson = "cloud";
    } else lesson = "again";
  }
  c.tonight = null;
  c.night += 1;
  return { paid, bonus, cut, lesson, gone };
}

export const seaDone = (c: Campaign): boolean => c.night >= NIGHTS[c.sea].length;
export interface Bill { due: number; paid: boolean; /** Nothing left to offer: the ship is gone. */ lost: boolean }
/** The bank comes at the end of every sea. It will wait once, for a price. */
export function settle(c: Campaign): Bill {
  const due = dueOf(c);
  if (c.money >= due) {
    c.money -= due;
    c.overdue = 0;
    c.late = false;
    return { due, paid: true, lost: false };
  }
  // Only once: an unpaid sea leaves a debt of its own.
  const late = c.late || c.sea === "ring";
  if (!late) {
    c.late = true;
    c.overdue = Math.round(((due - c.money) * LATE_FEE) / 100) * 100;
    c.money = 0;
  }
  return { due, paid: false, lost: late };
}
/** On to the next sea. A new captain's file starts thin: Renn keeps what she learned, not where you were. */
export function nextSea(c: Campaign): boolean {
  const next = ORDER[ORDER.indexOf(c.sea) + 1];
  if (!next) return false;
  c.sea = next;
  c.night = 0;
  c.strikes = 0;
  c.learned = { ...c.learned, exitX: null };
  return true;
}
