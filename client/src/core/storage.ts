import { normalizeProfile } from "./economy";
import type { CaptainProfile } from "./types";

const PROFILE_KEY = "galewake.profile";
const HANDLE_KEY = "galewake.handle";

export function loadProfile(): CaptainProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return normalizeProfile(JSON.parse(raw) as CaptainProfile);
  } catch {
    return null;
  }
}

export function saveProfile(profile: CaptainProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  localStorage.setItem(HANDLE_KEY, profile.handle);
}

export function loadHandle(): string | null {
  return localStorage.getItem(HANDLE_KEY);
}
