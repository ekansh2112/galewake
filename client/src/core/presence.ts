export function honestOnlineCount(live: number | null | undefined, connected: boolean): number {
  const n = Math.max(0, Math.floor(live ?? 0));
  if (n > 0) return n;
  return connected ? 1 : 1;
}

export function onlineLabel(live: number, solo = live <= 1): string {
  if (solo || live <= 1) return "Solo · 1 online";
  return `${live} online`;
}

export function titleLiveLabel(live: number): string {
  if (live <= 1) return "●  1 online (you)";
  return `●  ${live} Sailors Live`;
}
