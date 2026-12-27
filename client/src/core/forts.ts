import type { FortProp } from "./types";

export const CONQUER_GOLD = 180;

export interface ConqueredFort extends FortProp {
  captured: boolean;
}

export function conquerFort<T extends ConqueredFort>(fort: T): T {
  return { ...fort, captured: true, hp: 0 };
}

export function fortRemainsInWorld(_fort: { captured: boolean }): boolean {
  return true;
}

export function fortStopsFiring(fort: { captured: boolean }): boolean {
  return fort.captured;
}

export function conquerToast(gold = CONQUER_GOLD): string {
  return `⚔ FORT CONQUERED! +${gold} g`;
}

export function fortReward(fort: { vaultGold: number }): number {
  return fort.vaultGold;
}
