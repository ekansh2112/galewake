// The four seas. Each one adds a single new rule to the chart.
import type { Sea, SeaId } from "./sea.ts";

export const SEAS: Record<SeaId, Sea> = {
  strait: {
    id: "strait", name: "The Strait",
    isles: [{ x: 760, y: 420, r: 74 }, { x: 1740, y: 480, r: 88 }, { x: 860, y: 1130, r: 82 }, { x: 1690, y: 1160, r: 66 }, { x: 1230, y: 590, r: 40 }],
    lane: (x) => 770 + Math.sin(x / 420) * 46,
    from: { x: 270, y: 790, name: "Aster" }, to: { x: 2330, y: 740, name: "Belmar" },
    radar: 560, gossip: 120, shoals: [], ice: [], crowds: [], bergs: false,
  },
  shallows: {
    id: "shallows", name: "The Shallows",
    isles: [{ x: 1010, y: 250, r: 46 }, { x: 1950, y: 330, r: 62 }, { x: 1300, y: 1380, r: 54 }, { x: 690, y: 1240, r: 60 }],
    lane: (x) => 765 + Math.sin(x / 300) * 74,
    from: { x: 270, y: 790, name: "Belmar" }, to: { x: 2330, y: 770, name: "Low Haven" },
    radar: 520, gossip: 190,
    // Every other bank dries while its neighbour floods.
    shoals: [{ x: 960, y: 470, r: 96, phase: 0 }, { x: 1235, y: 420, r: 104, phase: 0.5 }, { x: 1520, y: 480, r: 98, phase: 0.1 }, { x: 1775, y: 540, r: 74, phase: 0.55 }, { x: 930, y: 1080, r: 98, phase: 0.5 }, { x: 1230, y: 1120, r: 104, phase: 0 }, { x: 1530, y: 1090, r: 96, phase: 0.45 }, { x: 1800, y: 1120, r: 80, phase: 0.95 }],
    ice: [], crowds: [{ x: 1390, y: 250 }, { x: 1110, y: 1310 }, { x: 1690, y: 1310 }], bergs: false,
  },
  ice: {
    id: "ice", name: "The Ice",
    isles: [{ x: 1900, y: 300, r: 84 }, { x: 740, y: 1210, r: 90 }, { x: 1640, y: 1330, r: 60 }],
    lane: (x) => 760 + Math.sin(x / 520) * 34,
    from: { x: 270, y: 780, name: "Low Haven" }, to: { x: 2330, y: 720, name: "Kaldvik" },
    radar: 540, gossip: 120, shoals: [], crowds: [], bergs: true,
    ice: [{ x: 1010, y: 360, rx: 210, ry: 130 }, { x: 1520, y: 470, rx: 190, ry: 100 }, { x: 1180, y: 1180, rx: 230, ry: 130 }, { x: 1800, y: 1060, rx: 180, ry: 95 }],
  },
  ring: {
    id: "ring", name: "The Ring",
    isles: [{ x: 830, y: 330, r: 60 }, { x: 1700, y: 190, r: 62 }, { x: 1260, y: 1400, r: 62 }, { x: 1900, y: 1180, r: 58 }, { x: 760, y: 1170, r: 52 }],
    lane: (x) => 760 + Math.sin(x / 380) * 58,
    from: { x: 270, y: 785, name: "Kaldvik" }, to: { x: 2330, y: 735, name: "Port Sel" },
    radar: 540, gossip: 150, shoals: [], ice: [], crowds: [], bergs: false,
  },
};
export const ORDER: readonly SeaId[] = ["strait", "shallows", "ice", "ring"];
