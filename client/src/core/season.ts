import { hashString } from "./rng";

const VOYAGE_NAMES = [
  "Tradewind Crown",
  "Pearlwake Run",
  "Brass Horizon",
  "Monsoon Lantern",
  "Corsair Ember",
  "Sunlit Compass",
  "Galehaven Tide",
  "Observatory Watch",
];

export interface SeasonInfo {
  year: number;
  week: number;
  voyageNumber: number;
  seed: number;
  id: string;
  name: string;
  startsAt: Date;
  endsAt: Date;
}

/** ISO week date: Thursday-based week year. */
export function isoWeekParts(date: Date): { year: number; week: number } {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return { year: utc.getUTCFullYear(), week };
}

export function isoWeekStart(year: number, week: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const day = jan4.getUTCDay() || 7;
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - day + 1 + (week - 1) * 7);
  return monday;
}

export function seasonFromDate(date: Date = new Date()): SeasonInfo {
  const { year, week } = isoWeekParts(date);
  const voyageNumber = week;
  const id = `${year}-W${String(week).padStart(2, "0")}`;
  const seed = hashString(`galewake:${id}`);
  const name = VOYAGE_NAMES[(week - 1) % VOYAGE_NAMES.length] ?? "Tradewind Crown";
  const startsAt = isoWeekStart(year, week);
  const endsAt = new Date(startsAt.getTime() + 7 * 86400000);
  return { year, week, voyageNumber, seed, id, name, startsAt, endsAt };
}

export function formatCountdown(endsAt: Date, now: Date = new Date()): string {
  const ms = Math.max(0, endsAt.getTime() - now.getTime());
  const days = Math.floor(ms / 86400000);
  const hours = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `Ends in ${days}d ${hours}h`;
  const minutes = Math.floor((ms % 3600000) / 60000);
  return `Ends in ${hours}h ${minutes}m`;
}
