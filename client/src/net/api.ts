import type { CaptainProfile, ModuleId, RankRow } from "../core/types";

const TOKEN_KEY = "galewake.token";
const PLAYER_KEY = "galewake.playerId";

export interface HarborPlayer {
  id: string;
  handle: string;
  auth_provider: "guest" | "google";
  banked_gold: number;
  upgrades: CaptainProfile["upgrades"];
}

export interface WorldCurrent {
  week_key: string;
  seed: number;
  name: string;
  discoveries: {
    island_id: string;
    island_name: string;
    first_charted_by: string;
    waypoint_hits: number;
  }[];
  live_sailors: number;
}

function apiBase(): string {
  const explicit = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "");
  if (explicit) return explicit;
  if (typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    return "http://127.0.0.1:8000";
  }
  return "https://galewake-api.onrender.com";
}

export function wsBase(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit) return explicit.replace(/\/$/, "");
  const base = apiBase();
  return base ? base.replace(/^http/, "ws") : "";
}

export function loadToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function loadPlayerId(): string | null {
  return localStorage.getItem(PLAYER_KEY);
}

export function saveSession(token: string, playerId: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PLAYER_KEY, playerId);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = loadToken();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Harbor request failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function pingHealth(): Promise<boolean> {
  const base = apiBase();
  if (!base) return false;
  try {
    const response = await fetch(`${base}/health`, { method: "GET" });
    if (response.ok) return true;
    const alias = await fetch(`${base}/api/health`, { method: "GET" });
    return alias.ok;
  } catch {
    return false;
  }
}

export async function guestSignIn(handle?: string): Promise<HarborPlayer> {
  const data = await request<{ token: string; player: HarborPlayer }>("/api/auth/guest", {
    method: "POST",
    body: JSON.stringify({ handle, token: loadToken() }),
  });
  saveSession(data.token, data.player.id);
  return data.player;
}

export async function googleSignIn(idToken: string, handle?: string): Promise<HarborPlayer> {
  const data = await request<{ token: string; player: HarborPlayer }>("/api/auth/google", {
    method: "POST",
    body: JSON.stringify({ id_token: idToken, handle, guest_token: loadToken() }),
  });
  saveSession(data.token, data.player.id);
  return data.player;
}

export async function fetchMe(): Promise<HarborPlayer> {
  return request<HarborPlayer>("/api/me");
}

export async function fetchWorld(): Promise<WorldCurrent> {
  return request<WorldCurrent>("/api/world/current");
}

export async function bankVoyage(payload: {
  banked_gold: number;
  islands_charted: number;
  pvp_salvaged: number;
  contracts_completed?: number;
  forts_conquered?: number;
  relics_collected?: number;
  night_multiplier?: number;
  discoveries: { island_id: string; island_name: string }[];
  waypoint_passes: string[];
}): Promise<HarborPlayer> {
  const data = await request<{ player: HarborPlayer }>("/api/runs/bank", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.player;
}

export async function sinkVoyage(payload: {
  lost_gold: number;
  islands_charted: number;
  pvp_salvaged: number;
}): Promise<HarborPlayer> {
  const data = await request<{ player: HarborPlayer }>("/api/runs/sink", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.player;
}

export async function plantBeacon(islandId: string, islandName: string): Promise<void> {
  await request("/api/beacons/plant", {
    method: "POST",
    body: JSON.stringify({ island_id: islandId, island_name: islandName }),
  });
}

export async function upgradeModule(module: ModuleId): Promise<HarborPlayer> {
  const data = await request<{ player: HarborPlayer }>("/api/shipyard/upgrade", {
    method: "POST",
    body: JSON.stringify({ module }),
  });
  return data.player;
}

export async function fetchLeaderboard(tab: "weekly" | "all_time" | "beacons"): Promise<RankRow[]> {
  const data = await request<{ rows: { handle: string; gold: number }[]; voyages?: { handle: string; gold: number }[] }>(
    `/api/leaderboard?tab=${tab}`,
  );
  return data.rows.map((row) => ({ handle: row.handle, gold: row.gold, note: "Harbor ranking" }));
}

export async function fetchVoyageBoard(): Promise<{ handle: string; gold: number }[]> {
  const data = await request<{ voyages?: { handle: string; gold: number }[] }>(`/api/leaderboard?tab=weekly`);
  return data.voyages ?? [];
}

export function applyHarborPlayer(profile: CaptainProfile, player: HarborPlayer): CaptainProfile {
  return {
    ...profile,
    handle: player.handle,
    authProvider: player.auth_provider,
    bankedGold: player.banked_gold,
    upgrades: player.upgrades,
  };
}
