// Everything you read. One entry per night in the Strait.
import type { Campaign, CargoId, Morning } from "./campaign.ts";

/** The broker, before each night. */
export const BROKER: readonly string[] = [
  "“Simple job. Out, load, home. Try not to be interesting.”",
  "“South this time, and two patrols. Somebody’s been asking about last night.”",
  "“They’ve put someone new in charge out there. Renn. She used to hunt submarines.”",
  "“Two buyers tonight, half each. Don’t ask why they won’t meet.”",
  "“This one’s nervous and won’t stop moving. Meet her where she’ll be, not where she is.”",
  "“Full moon. I’d stay home. You can’t afford to, of course.”",
  "“The forecast is terrible. I mean that as good news.”",
  "“Last night in the Strait. Then the bank wants its money, and I want a holiday.”",
];

/** The morning papers, by what you carried. */
export const NEWS: Record<CargoId, readonly string[]> = {
  medicine: [
    "Clinic in Port Sel reopens after eleven weeks. Nobody will say how.",
    "Port Sel doctor thanks “whoever is out there” on local radio.",
    "Insulin back on three pharmacy shelves. Ministry calls it “old stock”.",
    "Blockade office denies that boats are getting through. A boat got through.",
    "School in Port Sel opens its doors. Forty children, two teachers.",
    "Fishing crews won’t report lights at sea. “We saw the moon,” says one.",
    "Hospital keeps its generators running through the storm.",
    "New mural on the Port Sel harbour wall: a tanker with no name.",
  ],
  crude: [
    "Fuel prices steady despite blockade. Inspectors call it “a mystery”.",
    "Port Sel’s buses run again, on Tuesdays.",
    "Power cuts shortened to six hours. Bakeries open before dawn.",
    "Two companies bid for the same unmarked oil. Both deny it.",
    "Blockade “working as intended”, says minister, from a warm room.",
    "Heating oil on sale from a garage in Port Sel, at three times the price.",
    "Tanker seen in the storm. Then not seen.",
    "Somebody is getting rich in the Strait. Somebody always does.",
  ],
  crates: [
    "Shelling heard north of Port Sel. New weapons, officials say.",
    "Truce talks postponed. Neither side will say what changed.",
    "Bridge at Anselm destroyed overnight. Crossing closed.",
    "Port Sel clinic treats thirty-one. It has beds for twelve.",
    "“They have rockets now,” says a farmer. Nobody asks who “they” are.",
    "Two villages emptied. The road south is full of prams.",
    "Storm hides a night of fighting. Morning shows it.",
    "Blockade extended by a year, because of weapons coming in by sea.",
  ],
};

const AGAIN: Record<number, string> = {
  2: "Missed. But I know the engine now. An old ship with one bad bearing.",
  3: "Two meetings in one night. Greedy, or in debt. In my experience it’s debt.",
  4: "My officers want to fire a warning shot. I asked what we’d be warning them about. Nobody had an answer ready.",
  5: "A full moon, and still I missed them. I’m starting to wonder who taught them to read the sky.",
  6: "Nobody sane sails in that. So, not sane, or no choice. Tomorrow is my last night in the Strait too.",
};
/** What Renn writes about a captain who has carried medicine. */
const KIND: Record<number, string> = {
  4: "We stopped a fishing boat with insulin aboard. The skipper wouldn’t say where he got it. My youngest officer looked at the floor.",
  5: "I found a box of insulin floating by the third buoy. It’s in my locker. I haven’t logged it. I suppose I have now.",
};

/** Captain Renn’s log on the morning after night n (counted from 0), or nothing. */
export function rennLog(c: Campaign, n: number, morning: Morning, seized: boolean): string {
  const miles = Math.round((c.learned.exitX ?? 900) / 100);
  const wait = ` The ship left the lane about ${miles} miles out. I’ll be waiting there.`;
  switch (morning.lesson) {
    case null:
      return "";
    case "first":
      return `I take command of the blockade tomorrow. The file says ghosts and fog. I say it’s one tanker.${wait}`;
    case "ghost":
      return "Twice now I’ve chased a ship that wasn’t there. I won’t again. From tomorrow my crews check every signal twice, so a ghost is worth half as much.";
    case "cloud":
      return "The ship hides in cloud whenever a satellite comes. I’ve asked for drones. From tomorrow, cloud won’t hide anyone from my patrols.";
    case "again": {
      const kind = c.log.some((r) => r.cargo === "medicine" && !r.seized);
      const line = seized ? "We have the cargo. Not the captain, not yet." : ((kind && KIND[n]) || AGAIN[n] || "Missed again.");
      return line + wait;
    }
  }
}

export function ending(c: Campaign, debt: number): { title: string; text: string; log: string } {
  const count = (id: CargoId): number => c.log.filter((r) => r.cargo === id && !r.seized).length;
  const over = c.money - debt;
  const money = (v: number): string => `$${Math.abs(v).toLocaleString("en-US")}`;
  const after = count("crates") >= 3 ? "You’ve stopped reading the news from Port Sel." : count("medicine") >= 3 ? "Someone in Port Sel named a boat after yours. They had to guess the name." : "Some nights you wonder what was in the hold.";
  return over >= 0
    ? { title: "The ship is yours", text: `You pay the last of it and have ${money(over)} left. ${after}`, log: "The file is closed. I’d still like to meet whoever it was." }
    : { title: "The bank takes the ship", text: `You were ${money(over)} short. ${after}`, log: "I heard the tanker was sold. I kept the photographs." };
}
