export const COMBO_WINDOW_MS = 10_000;

export function comboMultiplier(streak: number): number {
  if (streak >= 5) return 4;
  if (streak >= 4) return 3;
  if (streak >= 3) return 2;
  if (streak >= 2) return 1.5;
  return 1;
}

export function comboLabel(streak: number): string {
  const mult = comboMultiplier(streak);
  if (mult >= 4) return "×4 FEVER!";
  if (mult > 1) return `×${mult}`;
  return streak > 0 ? "×1" : "";
}

export function nextCombo(streak: number, now: number, until: number): { streak: number; until: number } {
  const next = now < until ? streak + 1 : 1;
  return { streak: next, until: now + COMBO_WINDOW_MS };
}
