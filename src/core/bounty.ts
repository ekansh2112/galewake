/**
 * Bounty: the Armada's price on the captain's head. Unlike Heat (which cools once nobody
 * is looking), bounty stays with the captain from island to island and out at sea, until
 * it is paid off at a claimed dock. The higher the tier, the harder it is to shake marines:
 * Heat cools slower, wanted posters put garrisons on alert, and bounty hunters come looking.
 */

/** Gold of bounty added for each crime the Armada saw. */
export const BOUNTY_FOR = {
  assault: 12,
  major: 35,
  marineDown: 18,
  shipSunk: 45,
} as const;

export const BOUNTY_MAX = 999;
/** Bounty needed for tiers 1, 2 and 3. */
export const BOUNTY_TIERS = [100, 250, 450] as const;

export type BountyTier = 0 | 1 | 2 | 3;

export function bountyTier(bounty: number): BountyTier {
  let tier = 0;
  for (const threshold of BOUNTY_TIERS) if (bounty >= threshold) tier += 1;
  return tier as BountyTier;
}

export function addBounty(bounty: number, amount: number): number {
  return Math.max(0, Math.min(BOUNTY_MAX, Math.round(bounty + amount)));
}

/** Heat takes this many times longer to cool: wanted captains are remembered. */
export function heatCoolMultiplier(tier: BountyTier): number {
  return 1 + tier * 0.5;
}

/** Wanted posters: an unclaimed island's garrison is already looking for a captain this famous. */
export function arrivalHeat(tier: BountyTier, claimed: boolean): number {
  if (claimed) return 0;
  return tier >= 3 ? 2 : tier >= 2 ? 1 : 0;
}

/** Bounty hunters that track the captain on an island (they always know roughly where you are). */
export function islandHunterCount(tier: BountyTier): number {
  return tier;
}

/** Bounty hunter ships at sea: they hunt even an honest-looking ship. */
export function seaHunterCount(tier: BountyTier): number {
  return tier;
}

/** Lying low at a claimed island lets some of the story die down. */
export function bountyAfterLyingLow(bounty: number): number {
  return Math.floor(bounty * 0.75);
}
