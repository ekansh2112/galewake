import { beaconCount } from "./beacons";
import type { CaptainProfile, RankRow } from "./types";

export type RankTab = "weekly" | "charted" | "alltime";

function withYou(rows: RankRow[], you: RankRow): RankRow[] {
  const without = rows.filter((r) => r.handle !== you.handle);
  const merged = [...without, you].sort((a, b) => b.gold - a.gold);
  return merged.map((row) => ({ ...row, you: row.handle === you.handle }));
}

export function weeklyRanks(profile: CaptainProfile, weeklyGold: number): RankRow[] {
  return withYou([], {
    handle: profile.handle,
    gold: weeklyGold,
    note: `${beaconCount(profile)} Beacons · The Albatross`,
    you: true,
  });
}

export function allTimeRanks(profile: CaptainProfile): RankRow[] {
  return withYou([], {
    handle: profile.handle,
    gold: profile.lifetimeBanked,
    note: "Lifetime banked Gold",
    you: true,
  });
}

export function chartedRanks(profile: CaptainProfile): RankRow[] {
  return withYou([], {
    handle: profile.handle,
    gold: beaconCount(profile),
    note: `${beaconCount(profile)} landmarks this voyage`,
    you: true,
  });
}

export function ranksFor(tab: RankTab, profile: CaptainProfile, weeklyGold: number): RankRow[] {
  if (tab === "alltime") return allTimeRanks(profile);
  if (tab === "charted") return chartedRanks(profile);
  return weeklyRanks(profile, weeklyGold);
}
