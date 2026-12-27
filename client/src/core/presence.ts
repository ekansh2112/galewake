export function honestOnlineCount(live: number | null | undefined, connected: boolean): number {
  const n = Math.max(0, Math.floor(live ?? 0));
  if (n > 0) return n;
  return connected ? 1 : 0;
}

export function onlineLabel(live: number): string {
  if (live <= 0) return "Connecting…";
  if (live === 1) return "1 online (you)";
  return `${live} online`;
}

export function titleLiveLabel(live: number): string {
  if (live <= 0) return "●  Connecting to Live Sea";
  if (live === 1) return "●  1 online (you)";
  return `●  ${live} online`;
}
