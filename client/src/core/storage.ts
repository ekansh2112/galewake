import { deserializeFog, serializeFog } from "./fog";
import type { CaptainProfile } from "./types";

const PROFILE_KEY = "galewake.profile";
const HANDLE_KEY = "galewake.handle";

export function fogKey(seasonId: string): string {
  return `galewake.mist.${seasonId}`;
}

export function loadProfile(): CaptainProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CaptainProfile;
  } catch {
    return null;
  }
}

export function saveProfile(profile: CaptainProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  localStorage.setItem(HANDLE_KEY, profile.handle);
}

export function loadFog(seasonId: string): Set<string> {
  return deserializeFog(localStorage.getItem(fogKey(seasonId)));
}

export function saveFog(seasonId: string, revealed: Set<string>): void {
  localStorage.setItem(fogKey(seasonId), serializeFog(revealed));
}

export function loadHandle(): string | null {
  return localStorage.getItem(HANDLE_KEY);
}
