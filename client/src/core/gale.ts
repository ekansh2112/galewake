export const GALE_CHARGE_PER_HIT = 100 / 7;
export const GALE_RADIUS = 46;
export const GALE_DAMAGE = 42;
export const GALE_SURGE_MS = 1400;

export function addGaleCharge(charge: number, hits = 1): number {
  return Math.min(100, Math.max(0, charge + GALE_CHARGE_PER_HIT * hits));
}

export function galeReady(charge: number): boolean {
  return charge >= 100;
}

export function spendGale(charge: number): number {
  return galeReady(charge) ? 0 : charge;
}
