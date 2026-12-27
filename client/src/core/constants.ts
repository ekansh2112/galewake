export const WORLD_RADIUS = 5200;
export const HOME_PORT_RADIUS = 170;
export const ZONE_BOUNDS = {
  1: 1200,
  2: 2300,
  3: 3500,
  4: WORLD_RADIUS,
} as const;

export const CARGO_CAPACITY = 5;
export const GUST_READY = 55;
export const GUST_MAX = 100;
export const WAYPOINT_BONUS = 15;
export const STARTING_BANKED_GOLD = 800;
export const FOG_CELL = 72;
export const PLAYER_BASE_TURN = 3.4;
export const SINK_RESPAWN_MS = 1600;

export const BOT_HANDLES = [
  "@mira",
  "@kairo",
  "@tala",
  "@solen",
  "@renji",
  "@nora",
  "@veyra",
  "@bryn",
] as const;

export const SAMPLE_WEEKLY = [
  { handle: "@kairo", gold: 19420, note: "Tradewind Crown" },
  { handle: "@mira", gold: 16940, note: "Sunlit Atolls" },
  { handle: "@tala", gold: 15110, note: "First Charted" },
  { handle: "@solen", gold: 13850, note: "5 Beacons · 2 Salvage Tows" },
  { handle: "@renji", gold: 12640, note: "4 Beacons · Corsair Reach" },
  { handle: "@nora", gold: 11920, note: "6 Beacons · First Charted" },
  { handle: "@veyra", gold: 10480, note: "3 Beacons · 1 Salvage Tow" },
  { handle: "@bryn", gold: 9120, note: "2 Beacons · Tradewind Shoals" },
];

export const SAMPLE_ALLTIME = [
  { handle: "@kairo", gold: 88240, note: "Lifetime banked" },
  { handle: "@mira", gold: 80110, note: "Lifetime banked" },
  { handle: "@tala", gold: 74400, note: "Lifetime banked" },
  { handle: "@solen", gold: 69020, note: "Lifetime banked" },
  { handle: "@nora", gold: 61280, note: "Lifetime banked" },
  { handle: "@renji", gold: 58840, note: "Lifetime banked" },
  { handle: "@veyra", gold: 50110, note: "Lifetime banked" },
  { handle: "@bryn", gold: 44600, note: "Lifetime banked" },
];

export const SAMPLE_CHARTED = [
  { handle: "@nora", gold: 18, note: "18 landmarks this voyage" },
  { handle: "@kairo", gold: 16, note: "16 landmarks this voyage" },
  { handle: "@mira", gold: 14, note: "14 landmarks this voyage" },
  { handle: "@tala", gold: 12, note: "12 landmarks this voyage" },
  { handle: "@solen", gold: 11, note: "11 landmarks this voyage" },
  { handle: "@renji", gold: 9, note: "9 landmarks this voyage" },
  { handle: "@veyra", gold: 7, note: "7 landmarks this voyage" },
  { handle: "@bryn", gold: 5, note: "5 landmarks this voyage" },
];
