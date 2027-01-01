import { LAYOUTS } from "./layouts.ts";
import type { Pt, SeaId } from "./sea.ts";
import type { Surprise } from "./voyage.ts";

/** A ship you meet. With a speed it keeps sailing, so you meet it where it will be. */
export interface Stop extends Pt {
  name: string;
  vx?: number;
  vy?: number;
}

export interface Night {
  sea: SeaId;
  title: string;
  sky: string;
  /** Seconds between satellite passes. */
  sat: number;
  /** Moves the cloud pattern; chosen so that the night has a clean answer. */
  shift: number;
  /** Ticks by which the patrols start along their beat. */
  beat: number;
  clouds: number;
  drift: number;
  /** Patrols with a known beat, and ones only "last seen". */
  patrols: number;
  unknown: number;
  drones: number;
  renn: boolean;
  ghost: boolean;
  /** How far patrols see compared with a dark night. */
  moon: number;
  stops: readonly Stop[];
  /** Things the chart can't know, in order. */
  surprises: readonly Surprise[];
}

/** What the tuner chooses so that a night is fair: scripts/tune-running.ts writes layouts.ts. */
export interface Layout { sat: number; shift: number; beat: number; stops: ReadonlyArray<readonly [number, number]> }

type Plan = Omit<Night, "sea" | "sat" | "shift" | "beat" | "stops" | "drones" | "surprises" | "ghost" | "renn" | "unknown" | "moon" | "drift"> &
  Partial<Pick<Night, "drones" | "surprises" | "ghost" | "renn" | "unknown" | "moon" | "drift">> & { buyers?: ReadonlyArray<Partial<Stop>> };

const at = (seconds: number, kind: Surprise["kind"]): Surprise => ({ at: seconds, kind });
const two = [{ name: "First buyer" }, { name: "Second buyer" }];
const adrift = (vx: number, vy = 0): Partial<Stop> => ({ name: "Moving buyer", vx, vy });

const PLANS: Record<SeaId, readonly Plan[]> = {
  strait: [
    { title: "The first run", sky: "Broken cloud", clouds: 10, patrols: 1, renn: false, ghost: false },
    { title: "South of the lane", sky: "Broken cloud", clouds: 11, patrols: 2, renn: false },
    { title: "Captain Renn", sky: "Patchy cloud", clouds: 10, patrols: 1, unknown: 1 },
    { title: "Half here, half there", sky: "Broken cloud", clouds: 12, patrols: 2, buyers: two, surprises: [at(21, "engine")] },
    { title: "She won’t wait", sky: "Patchy cloud", clouds: 12, patrols: 1, unknown: 1, buyers: [adrift(7, 1)], surprises: [at(18, "wind")] },
    { title: "Full moon", sky: "Clear between clouds", clouds: 10, patrols: 2, moon: 1.1, surprises: [at(20, "distress")] },
    { title: "Weather", sky: "Storm. Thick, fast cloud", clouds: 15, patrols: 2, drift: 2.4, unknown: 1, moon: 0.95, surprises: [at(22, "stray")] },
    { title: "The last night in the Strait", sky: "Broken cloud", clouds: 14, patrols: 1, drift: 1.3, unknown: 1, buyers: [{ name: "First buyer" }, adrift(5)], surprises: [at(16, "distress"), at(34, "engine")] },
  ],
  shallows: [
    { title: "High water", sky: "Scattered cloud", clouds: 13, patrols: 1, renn: false },
    { title: "The crowd", sky: "Scattered cloud", clouds: 11, patrols: 2, surprises: [at(20, "distress")] },
    { title: "Low water", sky: "Mist patches", clouds: 12, patrols: 2, unknown: 1 },
    { title: "Two boats, one tide", sky: "Scattered cloud", clouds: 14, patrols: 1, unknown: 1, buyers: two, surprises: [at(24, "wind")] },
    { title: "She runs with the current", sky: "Mist patches", clouds: 13, patrols: 2, buyers: [adrift(8, 1)], surprises: [at(17, "engine")] },
    { title: "Harbour regatta", sky: "Clear between clouds", clouds: 11, patrols: 2, moon: 1.1, surprises: [at(19, "stray")] },
    { title: "Spring tide", sky: "Fast, low cloud", clouds: 15, patrols: 2, unknown: 1, drift: 2, surprises: [at(15, "distress"), at(33, "wind")] },
    { title: "Out past the last buoy", sky: "Mist patches", clouds: 14, patrols: 2, unknown: 1, buyers: [{ name: "First buyer" }, adrift(5)], surprises: [at(25, "engine")] },
  ],
  ice: [
    { title: "No cloud up here", sky: "Clear. Hide beside the icebergs", clouds: 12, patrols: 1, renn: false },
    { title: "Broken water", sky: "Clear and still", clouds: 12, patrols: 2, surprises: [at(22, "engine")] },
    { title: "The icebreaker", sky: "Clear and still", clouds: 13, patrols: 1, unknown: 1 },
    { title: "Twins", sky: "Snow haze, hard to see far", moon: 0.78, clouds: 14, patrols: 1, buyers: two, surprises: [at(20, "distress")] },
    { title: "Drift", sky: "The ice is moving", clouds: 14, patrols: 1, drift: 2.2, buyers: [adrift(6)] },
    { title: "Northern lights", sky: "Bright as evening", clouds: 13, patrols: 2, moon: 1.12, surprises: [at(18, "stray")] },
    { title: "Forty below", sky: "Snow haze", clouds: 15, patrols: 1, unknown: 1, surprises: [at(16, "engine"), at(33, "distress")] },
    { title: "The way south", sky: "Snow haze, hard to see far", moon: 0.78, clouds: 16, patrols: 1, unknown: 1, buyers: two, surprises: [at(27, "stray")] },
  ],
  ring: [
    { title: "Something overhead", sky: "Broken cloud", clouds: 14, patrols: 1, renn: false, drones: 1 },
    { title: "Closer", sky: "Broken cloud", clouds: 14, patrols: 2, drones: 1, surprises: [at(21, "distress")] },
    { title: "Three hands out", sky: "Patchy cloud", clouds: 15, patrols: 1, unknown: 1, drones: 1, buyers: two },
    { title: "The long way", sky: "Storm", clouds: 18, patrols: 2, drones: 1, drift: 2.2, surprises: [at(20, "engine")] },
    { title: "Her last report", sky: "Patchy cloud", clouds: 14, patrols: 2, unknown: 1, drones: 1, buyers: [adrift(7, 1)], surprises: [at(18, "wind")] },
    { title: "Everyone is watching", sky: "Full moon", clouds: 14, patrols: 2, drones: 1, moon: 1.06 },
    { title: "The night before", sky: "Broken cloud", clouds: 16, patrols: 2, unknown: 1, drones: 2, surprises: [at(17, "distress"), at(35, "stray")] },
    { title: "Port Sel", sky: "Broken cloud, smoke from the city", clouds: 17, patrols: 2, unknown: 1, drones: 1, moon: 0.85, buyers: two, surprises: [at(26, "engine")] },
  ],
};

const build = (sea: SeaId): readonly Night[] =>
  PLANS[sea].map(({ buyers = [{}], ...plan }, n): Night => {
    const l = LAYOUTS[sea][n]!;
    return {
      sea, drones: 0, unknown: 0, renn: true, ghost: true, moon: 1, drift: 1, surprises: [], ...plan, sat: l.sat, shift: l.shift, beat: l.beat,
      stops: buyers.map((b, i) => ({ name: "Buyer", x: l.stops[i]![0], y: l.stops[i]![1], ...b })),
    };
  });
export const NIGHTS: Record<SeaId, readonly Night[]> = { strait: build("strait"), shallows: build("shallows"), ice: build("ice"), ring: build("ring") };
export const STRAIT = NIGHTS.strait;
