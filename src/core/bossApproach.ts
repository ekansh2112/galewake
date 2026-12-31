import type { IslandId, IslandProgress, SaveState } from "./types";
import { getIsland } from "./worldData";

/** Each island's boss gate opens with three Wake Sigils. */
export const SIGILS_NEEDED = 3;
/** The Armada citadel's gate also stays shut until three other bosses have fallen. */
export const SPIRE_CLAIMS_NEEDED = 3;

export function islandProgress(state: Pick<SaveState, "islands">, islandId: IslandId): IslandProgress {
  return state.islands?.[islandId] ?? { sigils: [], itemFound: false, favourDone: false };
}

export interface BossGateState {
  open: boolean;
  sigils: number;
  need: number;
  /** Why it is shut, if it is. */
  blockedBy: "sigils" | "claims" | null;
  claims: number;
}

export function bossGateState(
  state: Pick<SaveState, "islands" | "bosses">,
  islandId: IslandId,
): BossGateState {
  const sigils = islandProgress(state, islandId).sigils.length;
  // Lantern Quay starts claimed as the home port, so count beaten bosses, not claims.
  const claims = Object.entries(state.bosses).filter(([id, boss]) => id !== "admiral-veyra" && boss.defeated).length;
  const bossDefeated = state.bosses[getIsland(islandId).bossId]?.defeated ?? false;
  const needsClaims = islandId === "iron-spire" && claims < SPIRE_CLAIMS_NEEDED;
  const blockedBy = bossDefeated ? null : needsClaims ? "claims" : sigils < SIGILS_NEEDED ? "sigils" : null;
  return { open: blockedBy === null, sigils, need: SIGILS_NEEDED, blockedBy, claims };
}
