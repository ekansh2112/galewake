export const BEACON_HIDE_DIST = 95;
export const BEACON_SHOW_DIST = 95;
export const BOSS_BAR_RANGE = 240;
export const BOSS_BAR_HIDE_RANGE = 250;

export function shouldShowBeacon(opts: {
  dist: number;
  onScreen: boolean;
}): boolean {
  if (opts.dist <= BEACON_HIDE_DIST) return false;
  if (opts.onScreen && opts.dist <= 140) return false;
  return opts.dist > BEACON_SHOW_DIST || !opts.onScreen;
}

export function targetOnScreen(
  sx: number,
  sy: number,
  width: number,
  height: number,
  margin = 36,
): boolean {
  return sx >= margin && sy >= margin && sx <= width - margin && sy <= height - margin;
}

export function shouldShowBossBar(opts: {
  dist: number;
  engaged: boolean;
}): boolean {
  if (opts.engaged) return true;
  return opts.dist <= BOSS_BAR_RANGE;
}

export const SNAKE_PERK_KEYS = [
  "twin_broadside",
  "chain_shot",
  "ramming_prow",
  "powder_kegs",
  "tailwind_sails",
  "emergency_patch",
  "gold_magnet",
] as const;

export function containsRawPerkKey(text: string): boolean {
  return SNAKE_PERK_KEYS.some((key) => text.includes(key));
}
