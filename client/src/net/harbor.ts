import { beaconCount } from "../core/beacons";
import { SAMPLE_ALLTIME, SAMPLE_CHARTED, SAMPLE_WEEKLY } from "../core/constants";
import { ranksFor, type RankTab } from "../core/leaderboard";
import type { CaptainProfile, RankRow } from "../core/types";
import {
  applyHarborPlayer,
  bankVoyage,
  fetchLeaderboard,
  fetchMe,
  fetchWorld,
  googleSignIn,
  guestSignIn,
  loadToken,
  pingHealth,
  plantBeacon,
  sinkVoyage,
  upgradeModule,
  type HarborPlayer,
  type WorldCurrent,
} from "./api";
import { SeaLink } from "./sea";

export const seaLink = new SeaLink();

export const harbor = {
  awake: false,
  synced: false,
  world: null as WorldCurrent | null,
  ranks: {
    weekly: [] as RankRow[],
    charted: [] as RankRow[],
    alltime: [] as RankRow[],
  },
};

function publish(): void {
  (window as unknown as { __galewakeHarbor: typeof harbor }).__galewakeHarbor = harbor;
}

export async function wakeHarbor(): Promise<boolean> {
  harbor.awake = await pingHealth();
  publish();
  return harbor.awake;
}

export function startHarborWatch(onAwake: () => void): void {
  const tick = async () => {
    const awake = await wakeHarbor();
    if (awake) onAwake();
    else window.setTimeout(() => void tick(), 2500);
  };
  void tick();
}

export async function syncGuest(handle: string, profile: CaptainProfile): Promise<CaptainProfile> {
  if (!(await wakeHarbor())) return profile;
  try {
    const player = loadToken() ? await fetchMe().catch(() => guestSignIn(handle)) : await guestSignIn(handle);
    harbor.synced = true;
    publish();
    return applyHarborPlayer(profile, player);
  } catch {
    return profile;
  }
}

export async function syncGoogle(idToken: string, profile: CaptainProfile): Promise<CaptainProfile> {
  if (!(await wakeHarbor())) return profile;
  const player = await googleSignIn(idToken, profile.handle);
  harbor.synced = true;
  publish();
  return applyHarborPlayer(profile, player);
}

export async function refreshWorld(profile: CaptainProfile): Promise<CaptainProfile> {
  if (!harbor.awake) return profile;
  try {
    harbor.world = await fetchWorld();
    const beacons = { ...profile.beacons };
    for (const discovery of harbor.world.discoveries) {
      if (discovery.first_charted_by !== profile.handle || beacons[discovery.island_id]) continue;
      beacons[discovery.island_id] = {
        islandId: discovery.island_id,
        firstCharted: true,
        plantedAt: Date.now(),
        waypointHits: discovery.waypoint_hits,
      };
    }
    publish();
    return { ...profile, beacons };
  } catch {
    return profile;
  }
}

export async function refreshRanks(profile: CaptainProfile, weeklyGold: number): Promise<void> {
  if (!harbor.awake) {
    harbor.ranks.weekly = ranksFor("weekly", profile, weeklyGold);
    harbor.ranks.charted = ranksFor("charted", profile, weeklyGold);
    harbor.ranks.alltime = ranksFor("alltime", profile, weeklyGold);
    publish();
    return;
  }
  try {
    const [weekly, beacons, allTime] = await Promise.all([
      fetchLeaderboard("weekly"),
      fetchLeaderboard("beacons"),
      fetchLeaderboard("all_time"),
    ]);
    harbor.ranks.weekly = fillFlavor(markYou(weekly, profile, weeklyGold || profile.lifetimeBanked), SAMPLE_WEEKLY, profile);
    harbor.ranks.charted = fillFlavor(markYou(beacons, profile, beaconCount(profile)), SAMPLE_CHARTED, profile);
    harbor.ranks.alltime = fillFlavor(markYou(allTime, profile, profile.bankedGold), SAMPLE_ALLTIME, profile);
  } catch {
    harbor.ranks.weekly = ranksFor("weekly", profile, weeklyGold);
    harbor.ranks.charted = ranksFor("charted", profile, weeklyGold);
    harbor.ranks.alltime = ranksFor("alltime", profile, weeklyGold);
  }
  publish();
}

function markYou(rows: RankRow[], profile: CaptainProfile, fallbackGold: number): RankRow[] {
  const mapped = rows.map((row) => ({
    ...row,
    you: row.handle === profile.handle,
    note: row.note || "Harbor ranking",
  }));
  if (!mapped.some((row) => row.you)) {
    mapped.push({
      handle: profile.handle,
      gold: fallbackGold,
      note: "Your voyage",
      you: true,
    });
  }
  return mapped.sort((a, b) => b.gold - a.gold);
}

function fillFlavor(live: RankRow[], flavor: RankRow[], profile: CaptainProfile): RankRow[] {
  const seen = new Set(live.map((row) => row.handle));
  const extra = flavor
    .filter((row) => !seen.has(row.handle) && row.handle !== profile.handle)
    .map((row) => ({ ...row, you: false }));
  return [...live, ...extra].sort((a, b) => b.gold - a.gold).map((row) => ({
    ...row,
    you: row.handle === profile.handle,
  }));
}

export async function harborBank(
  profile: CaptainProfile,
  payload: {
    banked_gold: number;
    islands_charted: number;
    pvp_salvaged: number;
    discoveries: { island_id: string; island_name: string }[];
    waypoint_passes: string[];
  },
): Promise<CaptainProfile> {
  if (!harbor.awake || !loadToken()) return profile;
  try {
    const player = await bankVoyage(payload);
    return applyHarborPlayer(profile, player);
  } catch {
    return profile;
  }
}

export async function harborSink(
  profile: CaptainProfile,
  payload: { lost_gold: number; islands_charted: number; pvp_salvaged: number },
): Promise<CaptainProfile> {
  if (!harbor.awake || !loadToken()) return profile;
  try {
    const player = await sinkVoyage(payload);
    return applyHarborPlayer(profile, player);
  } catch {
    return profile;
  }
}

export async function harborPlant(islandId: string, islandName: string): Promise<void> {
  if (!harbor.awake || !loadToken()) return;
  try {
    await plantBeacon(islandId, islandName);
    harbor.world = await fetchWorld();
    publish();
  } catch {
    /* offline plant still lives on the local chart */
  }
}

export async function harborUpgrade(module: import("../core/types").ModuleId): Promise<HarborPlayer | null> {
  if (!harbor.awake || !loadToken()) return null;
  try {
    return await upgradeModule(module);
  } catch {
    return null;
  }
}

export function ranksForTab(tab: RankTab, profile: CaptainProfile, weeklyGold: number): RankRow[] {
  const live = tab === "charted" ? harbor.ranks.charted : tab === "alltime" ? harbor.ranks.alltime : harbor.ranks.weekly;
  if (live.length) return live;
  return ranksFor(tab, profile, weeklyGold);
}

publish();
