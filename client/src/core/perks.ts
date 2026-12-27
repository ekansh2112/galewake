export type PerkId =
  | "twin_broadside"
  | "chain_shot"
  | "ramming_prow"
  | "powder_kegs"
  | "tailwind_sails"
  | "emergency_patch"
  | "gold_magnet";

export interface PerkDef {
  id: PerkId;
  name: string;
  blurb: string;
  icon: string;
}

export const PERK_POOL: PerkDef[] = [
  { id: "twin_broadside", name: "Twin Broadside", blurb: "+1 extra cannonball per volley", icon: "💥" },
  { id: "chain_shot", name: "Chain Shot", blurb: "Hits slow enemies 40%", icon: "⛓️" },
  { id: "ramming_prow", name: "Ramming Prow", blurb: "Dash through foes for ram damage", icon: "🛡️" },
  { id: "powder_kegs", name: "Powder Kegs", blurb: "Dash drops explosive barrels", icon: "🛢️" },
  { id: "tailwind_sails", name: "Tailwind Sails", blurb: "+25% speed and faster dash", icon: "🌬️" },
  { id: "emergency_patch", name: "Emergency Patch", blurb: "Restore 2 hearts and +1 max heart", icon: "❤️" },
  { id: "gold_magnet", name: "Gold Magnet", blurb: "Larger chest pickup radius", icon: "🧲" },
];

export interface RunPerks {
  owned: PerkId[];
}

export function emptyPerks(): RunPerks {
  return { owned: [] };
}

export function hasPerk(perks: RunPerks, id: PerkId): boolean {
  return perks.owned.includes(id);
}

export function perkById(id: PerkId): PerkDef {
  return PERK_POOL.find((perk) => perk.id === id) ?? PERK_POOL[0]!;
}

export function perkPillLabel(id: PerkId): string {
  const perk = perkById(id);
  return `${perk.icon} ${perk.name}`;
}

export function draftPerks(owned: PerkId[], rng: () => number = Math.random): PerkDef[] {
  const pool = PERK_POOL.filter((perk) => !owned.includes(perk.id));
  const source = pool.length >= 3 ? pool : PERK_POOL;
  const copy = [...source];
  const picked: PerkDef[] = [];
  while (picked.length < 3 && copy.length) {
    const index = Math.floor(rng() * copy.length);
    picked.push(copy.splice(index, 1)[0]!);
  }
  return picked;
}

export function applyPerk(perks: RunPerks, id: PerkId): RunPerks {
  if (perks.owned.includes(id)) return perks;
  return { owned: [...perks.owned, id] };
}

export function volleyCount(perks: RunPerks): number {
  return hasPerk(perks, "twin_broadside") ? 4 : 3;
}

export function sailMultiplier(perks: RunPerks): number {
  return hasPerk(perks, "tailwind_sails") ? 1.25 : 1;
}

export function dashCooldownMs(base: number, perks: RunPerks): number {
  return hasPerk(perks, "tailwind_sails") ? Math.round(base * 0.72) : base;
}

export function pickupBonus(perks: RunPerks): number {
  return hasPerk(perks, "gold_magnet") ? 3.2 : 0;
}

export function chainSlow(perks: RunPerks): number {
  return hasPerk(perks, "chain_shot") ? 0.6 : 1;
}
