export function normalizeRoom(raw: string | null | undefined): string {
  if (!raw) return "PUBLIC";
  const clean = raw.trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (!clean || clean === "PUBLIC") return "PUBLIC";
  return clean.length === 4 ? clean : "PUBLIC";
}

export function shardForRoom(room: string): string {
  const normalized = normalizeRoom(room);
  return normalized === "PUBLIC" ? "default" : normalized;
}

export function roomFromSearch(search: string): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return normalizeRoom(params.get("room"));
}

export function inviteUrl(room: string, href: string): string {
  const url = new URL(href);
  const normalized = normalizeRoom(room);
  if (normalized === "PUBLIC") url.searchParams.delete("room");
  else url.searchParams.set("room", normalized);
  return url.toString();
}

export function randomRoomCode(rng: () => number = Math.random): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < 4; i += 1) out += letters[Math.floor(rng() * letters.length)] ?? "A";
  return out;
}

export function sailorLabel(handle: string, bot: boolean): string {
  return bot ? `${handle} [BOT]` : handle;
}
