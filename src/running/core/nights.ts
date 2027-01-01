import type { Pt } from "./sea.ts";

/** A ship you meet. With a speed it keeps sailing, so you meet it where it will be. */
export interface Stop extends Pt {
  name: string;
  vx?: number;
  vy?: number;
}

export interface Night {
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
  renn: boolean;
  ghost: boolean;
  /** How far patrols see compared with a dark night. */
  moon: number;
  stops: readonly Stop[];
}

// Eight nights in the Strait. tests/running/nights.test.ts proves each one has a clean route.
export const STRAIT: readonly Night[] = [
  { title: "The first run", sky: "Broken cloud", sat: 10.8, shift: 1577, beat: 0, clouds: 10, drift: 1, patrols: 1, unknown: 0, renn: false, ghost: false, moon: 1, stops: [{ x: 1240, y: 220, name: "Buyer" }] },
  { title: "South of the lane", sky: "Broken cloud", sat: 10.5, shift: 1045, beat: 0, clouds: 11, drift: 1, patrols: 2, unknown: 0, renn: false, ghost: true, moon: 1, stops: [{ x: 1180, y: 1290, name: "Buyer" }] },
  { title: "Captain Renn", sky: "Patchy cloud", sat: 10.8, shift: 463, beat: 65, clouds: 10, drift: 1, patrols: 1, unknown: 1, renn: true, ghost: true, moon: 1, stops: [{ x: 1450, y: 250, name: "Buyer" }] },
  { title: "Half here, half there", sky: "Broken cloud", sat: 10.9, shift: 1532, beat: 162, clouds: 12, drift: 1, patrols: 2, unknown: 0, renn: true, ghost: true, moon: 1, stops: [{ x: 1080, y: 1220, name: "First buyer" }, { x: 1580, y: 1290, name: "Second buyer" }] },
  { title: "She won’t wait", sky: "Patchy cloud", sat: 10.1, shift: 913, beat: 19, clouds: 12, drift: 1, patrols: 1, unknown: 1, renn: true, ghost: true, moon: 1, stops: [{ x: 1180, y: 220, vx: 7, vy: 1, name: "Moving buyer" }] },
  { title: "Full moon", sky: "Clear between clouds", sat: 9.2, shift: 174, beat: 19, clouds: 10, drift: 1, patrols: 2, unknown: 0, renn: true, ghost: true, moon: 1.1, stops: [{ x: 1160, y: 1365, name: "Buyer" }] },
  { title: "Weather", sky: "Storm. Thick, fast cloud", sat: 9.1, shift: 530, beat: 0, clouds: 15, drift: 2.4, patrols: 2, unknown: 1, renn: true, ghost: true, moon: 0.95, stops: [{ x: 1490, y: 1290, name: "Buyer" }] },
  { title: "The last night in the Strait", sky: "Broken cloud", sat: 9.6, shift: 138, beat: 2, clouds: 14, drift: 1.3, patrols: 1, unknown: 1, renn: true, ghost: true, moon: 1, stops: [{ x: 1180, y: 1300, name: "First buyer" }, { x: 1400, y: 1220, vx: 5, vy: 0, name: "Moving buyer" }] },
];
