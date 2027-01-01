// The daily run and endless nights: the same rules, outside the story.
import { newCampaign, type Campaign, type CargoId } from "./campaign.ts";
import { ORDER } from "./seas.ts";
import { seeded } from "./sea.ts";

/** Everyone gets the same night on the same date (in UTC). */
export function dailyRun(date: Date): { day: string; c: Campaign; cargo: CargoId } {
  const day = date.toISOString().slice(0, 10);
  const random = seeded(Number(day.replaceAll("-", "")));
  for (let i = 0; i < 5; i += 1) random();
  const c: Campaign = { ...newCampaign(), sea: ORDER[Math.floor(random() * 4)]!, night: 2 + Math.floor(random() * 6) };
  c.learned.exitX = 880 + Math.floor(random() * 5) * 80;
  const cargo = (["crude", "medicine", "grain", "parts"] as const)[Math.floor(random() * 4)]!;
  return { day, c, cargo };
}

export interface DailyResult { seized: boolean; photos: number; heat: number; seconds: number; /** Share of the pay you kept after bribes, 0 to 1. */ paid: number }
export function shareText(day: string, sea: string, r: DailyResult): { score: number; text: string } {
  const score = r.seized ? 0 : Math.max(5, Math.round(100 * r.paid - r.photos * 15 - r.heat * 0.3));
  const photos = r.photos ? `${r.photos} ${r.photos === 1 ? "photo" : "photos"} of me` : "nobody saw me";
  return { score, text: `Running Dark, ${day}\n${sea}: ${r.seized ? "seized" : `${score} out of 100, ${photos}`}` };
}

/** A new sea and night, harder ones later. */
export function endlessNext(c: Campaign, nights: number, random: () => number): void {
  const from = Math.min(4, Math.floor(nights / 2));
  const was = c.sea;
  while (c.sea === was) c.sea = ORDER[Math.floor(random() * ORDER.length)]!;
  c.night = Math.min(7, from + Math.floor(random() * 4));
}
export function endlessStart(random: () => number): Campaign {
  const c: Campaign = { ...newCampaign(), money: 30_000 };
  endlessNext(c, 0, random);
  return c;
}
