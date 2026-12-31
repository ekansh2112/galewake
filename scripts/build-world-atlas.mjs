// Builds the island world atlas: public/assets/world/world.png + world.json (Phaser JSON hash).
// Ground tiles are 16x16 art pixels, drawn at 3x (48 game px) like the rest of the island.
// Every pixel is drawn here, so the art is original. Run with: npm run atlas
import path from "node:path";
import { OUTLINE, Sprite, hex, mix, noise, writeAtlas } from "./pixel-art.mjs";

const OUT_DIR = path.resolve("public/assets/world");
const T = 16;

// One palette per island biome. Bright and saturated to match the party UI.
export const BIOMES = {
  "lantern-harbor": {
    grass: ["#5fd068", "#47b955", "#86e87c"], flowers: ["#ffffff", "#ffe14a", "#ff8fb1"],
    path: ["#efcf8e", "#d6a965", "#fff0c2"], sand: ["#f7e2a4", "#e8c77e"],
    water: ["#34c0e0", "#239dc8", "#c6f6ff"],
  },
  "cinder-volcanic": {
    grass: ["#8a7f74", "#6f645b", "#a99c8e"], flowers: ["#ff7a2e", "#ffd23f", "#ff4f4f"],
    path: ["#4a3f3c", "#352c2a", "#6a5a55"], sand: ["#3c3433", "#2c2524"],
    water: ["#2c9fc0", "#1d7ea3", "#bdeeff"],
  },
  "bell-market": {
    grass: ["#7bd85c", "#5fbd47", "#a2ef7c"], flowers: ["#ffffff", "#ff9a1f", "#c07bff"],
    path: ["#d9c3a6", "#b89f80", "#f1e2cc"], sand: ["#f7e2a4", "#e8c77e"],
    water: ["#34c0e0", "#239dc8", "#c6f6ff"],
  },
  "glass-reef": {
    grass: ["#7fe6c8", "#5ccbab", "#b2f7e4"], flowers: ["#ffffff", "#ff9ad5", "#9fe6ff"],
    path: ["#f6e9f4", "#dcc6d8", "#ffffff"], sand: ["#fbeaf2", "#eccfe0"],
    water: ["#3ed3e8", "#22a9cf", "#d6fbff"],
  },
  "mire-mangrove": {
    grass: ["#5f9e4e", "#477f3c", "#7fbd62"], flowers: ["#d6ff5a", "#ffe14a", "#9fe6ff"],
    path: ["#8a6a45", "#6c5034", "#a8865c"], sand: ["#9c8a5a", "#7f6f45"],
    water: ["#3aa89a", "#2a857a", "#c3f2e8"],
  },
  "iron-citadel": {
    grass: ["#8fa0ad", "#75868f", "#adbcc7"], flowers: ["#ffffff", "#ffd23f", "#ff5a5a"],
    path: ["#5f6b78", "#4a5561", "#7d8a98"], sand: ["#c2b9a8", "#a69d8b"],
    water: ["#2f9fd0", "#1f7cad", "#c6f0ff"],
  },
};

// ---------------------------------------------------------------- ground tiles
function grass(pal, variant, seed) {
  const s = new Sprite(T, T);
  const [base0, dark, light] = pal.grass;
  // variant 3 is a slightly deeper meadow tone, used in soft patches so fields aren't flat
  const base = variant === 3 ? mix(base0, dark, 0.35).slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("").replace(/^/, "#") : base0;
  s.rect(0, 0, T, T, hex(base));
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      const n = noise(x, y, seed);
      if (n < 0.06) s.set(x, y, hex(dark));
      else if (n > 0.95) s.set(x, y, hex(light));
    }
  }
  if (variant === 1) {
    // two grass tufts
    for (const [tx, ty] of [[4, 9], [11, 4]]) {
      s.set(tx, ty, hex(dark));
      s.set(tx + 2, ty, hex(dark));
      s.set(tx + 1, ty - 1, hex(dark));
      s.set(tx + 1, ty, hex(light));
      s.set(tx - 1, ty - 1, hex(light));
    }
  }
  if (variant === 2) {
    // a few flowers with a light centre
    pal.flowers.forEach((f, i) => {
      const fx = 3 + ((i * 5 + seed) % 10);
      const fy = 3 + ((i * 7 + seed * 3) % 10);
      s.set(fx, fy - 1, hex(f));
      s.set(fx - 1, fy, hex(f));
      s.set(fx + 1, fy, hex(f));
      s.set(fx, fy + 1, hex(f));
      s.set(fx, fy, hex("#ffe14a"));
    });
  }
  return s;
}

/**
 * Path tile for a 4-bit neighbour mask (N=1, E=2, S=4, W=8 means the path continues that way).
 * Open sides keep a 2 px grass margin with a darker rim, and corners round off.
 */
function pathTile(pal, mask) {
  const s = grass(pal, 0, 40 + mask);
  const [fill, rim, pebble] = pal.path;
  const n = mask & 1;
  const e = mask & 2;
  const so = mask & 4;
  const w = mask & 8;
  const inside = (x, y) => {
    if (x < 0 || y < 0 || x >= T || y >= T) return false;
    const top = n ? 0 : 2;
    const bottom = so ? T : T - 2;
    const left = w ? 0 : 2;
    const right = e ? T : T - 2;
    if (x < left || x >= right || y < top || y >= bottom) return false;
    const r = 5;
    const corner = (cx, cy) => (x - cx) ** 2 + (y - cy) ** 2 > r * r;
    if (!n && !w && x < left + r && y < top + r && corner(left + r - 0.5, top + r - 0.5)) return false;
    if (!n && !e && x >= right - r && y < top + r && corner(right - r - 0.5, top + r - 0.5)) return false;
    if (!so && !w && x < left + r && y >= bottom - r && corner(left + r - 0.5, bottom - r - 0.5)) return false;
    if (!so && !e && x >= right - r && y >= bottom - r && corner(right - r - 0.5, bottom - r - 0.5)) return false;
    return true;
  };
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      if (!inside(x, y)) continue;
      const edge =
        (!inside(x - 1, y) && !(x === 0 && w)) ||
        (!inside(x + 1, y) && !(x === T - 1 && e)) ||
        (!inside(x, y - 1) && !(y === 0 && n)) ||
        (!inside(x, y + 1) && !(y === T - 1 && so));
      const k = noise(x, y, 7);
      s.set(x, y, hex(edge ? rim : k > 0.93 ? pebble : k < 0.05 ? rim : fill));
    }
  }
  return s;
}

function sand(pal, seed) {
  const s = new Sprite(T, T);
  s.rect(0, 0, T, T, hex(pal.sand[0]));
  for (let y = 0; y < T; y += 1) for (let x = 0; x < T; x += 1) if (noise(x, y, seed) < 0.08) s.set(x, y, hex(pal.sand[1]));
  return s;
}

/** Sand on the left blending into grass on the right with a wavy, rimmed edge. */
function sandToGrass(pal) {
  const s = sand(pal, 3);
  const g = grass(pal, 0, 9);
  for (let y = 0; y < T; y += 1) {
    const edge = 7 + Math.round(Math.sin(y * 0.8) * 2);
    for (let x = edge; x < T; x += 1) s.set(x, y, g.get(x, y));
    s.set(edge, y, hex(pal.grass[1]));
  }
  return s;
}

function water(pal, frame) {
  const s = new Sprite(T, T);
  const [base, deep, glint] = pal.water;
  s.rect(0, 0, T, T, hex(base));
  for (let y = 0; y < T; y += 1) for (let x = 0; x < T; x += 1) if (noise(x, y, 5) < 0.05) s.set(x, y, hex(deep));
  // soft wave marks, shifted a pixel on the second frame
  const o = frame;
  s.rect(2 + o, 4, 4, 1, mix(base, glint, 0.5));
  s.rect(9 - o, 11, 5, 1, mix(base, glint, 0.5));
  if (frame === 1) {
    s.set(12, 3, hex(glint));
    s.set(4, 12, hex(glint));
  }
  return s;
}

/** Water on the left, white foam line, sand on the right. */
function waterToSand(pal, frame) {
  const s = water(pal, frame);
  const sd = sand(pal, 11);
  for (let y = 0; y < T; y += 1) {
    const edge = 9 + Math.round(Math.sin(y * 0.7 + frame) * 1.5);
    for (let x = edge; x < T; x += 1) s.set(x, y, sd.get(x, y));
    s.set(edge - 1, y, hex("#ffffff"));
    s.set(edge - 2, y, hex("#ffffff", 200));
    if (noise(1, y, frame) < 0.4) s.set(edge - 3, y, hex("#ffffff", 140));
  }
  return s;
}

/** Pier deck seen from above: boards run across; edge "n" has a rim, edge "s" a rim and posts. */
function plank(edge) {
  const s = new Sprite(T, T);
  for (let x = 0; x < T; x += 1) {
    const board = Math.floor(x / 4);
    s.rect(x, 0, 1, T, hex(board % 2 ? "#d99b58" : "#e7ab66"));
    if (x % 4 === 3) s.rect(x, 0, 1, T, hex("#a8642e"));
  }
  for (const [x, y] of [[1, 3], [5, 12], [9, 4], [13, 11]]) s.set(x, y, hex("#7a4420"));
  if (edge === "n") {
    s.rect(0, 0, T, 2, hex("#5a3418"));
    s.rect(0, 2, T, 1, hex("#f5c88a"));
  }
  if (edge === "s") {
    s.rect(0, 12, T, 2, hex("#8a5530"));
    s.rect(0, 14, T, 2, hex("#5a3418"));
    s.rect(2, 12, 3, 4, hex("#5a3418"));
    s.rect(11, 12, 3, 4, hex("#5a3418"));
  }
  return s;
}

// ---------------------------------------------------------------- props
function shadow(w, h) {
  const s = new Sprite(w, h);
  s.oval(w / 2, h / 2, w / 2, h / 2, hex("#0b2030", 70));
  return s;
}

function palm(sway = 0) {
  const s = new Sprite(44, 56);
  const cx = 22;
  // curved, ringed trunk
  for (let y = 20; y < 55; y += 1) {
    const x = cx - 2 + Math.round(Math.sin((y - 20) / 12) * 3) + (y < 28 ? sway : 0);
    s.rect(x, y, 5, 1, hex(y % 3 === 0 ? "#9a5c2c" : "#c47c3e"));
    s.set(x + 4, y, hex("#9a5c2c"));
    s.set(x, y, hex("#e0a060"));
  }
  // fronds: dark under-layer, then light tops
  const fronds = [[-19, 7], [-14, -4], [-3, -10], [6, -10], [15, -4], [19, 7], [-9, 12], [10, 12]];
  const along = (dx, dy, t) => [cx + sway + dx * t, 20 + dy * t - Math.sin(t * Math.PI) * 4 + t * t * 6];
  for (const [dx, dy] of fronds) {
    for (let t = 0; t <= 1; t += 0.05) {
      const [x, y] = along(dx, dy, t);
      s.oval(x, y + 1, 3.2 - t * 1.6, 2.4 - t, hex("#1d8a33"));
    }
  }
  for (const [dx, dy] of fronds) {
    for (let t = 0; t <= 0.92; t += 0.05) {
      const [x, y] = along(dx, dy, t);
      s.oval(x, y, 2.4 - t * 1.2, 1.5 - t * 0.6, hex(t < 0.45 ? "#9dff7a" : "#3fd34a"));
    }
  }
  s.oval(cx - 3 + sway, 22, 2.2, 2.2, hex("#7a4a22"));
  s.oval(cx + 3 + sway, 22, 2.2, 2.2, hex("#7a4a22"));
  s.oval(cx + sway, 24, 2.2, 2.2, hex("#7a4a22"));
  s.set(cx - 4 + sway, 21, hex("#b87a42"));
  s.outline();
  return s;
}

function bush(pal) {
  const s = new Sprite(22, 16);
  s.oval(7, 9, 6, 5, hex("#1d8a33"));
  s.oval(14, 9, 6, 5, hex("#1d8a33"));
  s.oval(11, 6, 6, 5, hex("#1d8a33"));
  s.oval(7, 8, 5, 4, hex(pal.grass[0]));
  s.oval(14, 8, 5, 4, hex(pal.grass[0]));
  s.oval(11, 5, 5, 4, hex(pal.grass[2]));
  s.set(9, 3, hex("#ffffff"));
  s.set(6, 9, hex("#ff4f6b"));
  s.set(15, 7, hex("#ff4f6b"));
  s.outline();
  return s;
}

function rock() {
  const s = new Sprite(16, 12);
  s.round(1, 2, 14, 9, 4, hex("#8b8fa3"));
  s.round(2, 2, 10, 5, 3, hex("#b4b8c9"));
  s.set(4, 3, hex("#e2e5f0"));
  s.rect(9, 8, 4, 1, hex("#6b6f82"));
  s.outline();
  return s;
}

function house(roofKey) {
  const roofs = {
    red: ["#ff6a5e", "#d8423f", "#ffa094"],
    blue: ["#4fa8ff", "#2f74d6", "#a6d6ff"],
  };
  const [roof, roofDark, roofLight] = roofs[roofKey];
  const s = new Sprite(64, 60);
  // walls
  s.round(6, 26, 52, 32, 3, hex("#fff1d6"));
  s.rect(6, 50, 52, 7, hex("#efd5ac"));
  s.rect(6, 57, 52, 1, hex("#d8b98a"));
  // chimney
  s.round(44, 2, 8, 14, 1, hex("#c8624a"));
  s.rect(44, 2, 8, 2, hex("#7a3a2e"));
  // roof: big rounded shape with scalloped shingle rows
  s.round(1, 8, 62, 24, 10, hex(roofDark));
  s.round(2, 8, 60, 21, 10, hex(roof));
  for (let row = 0; row < 4; row += 1) {
    const y = 13 + row * 4;
    for (let x = 4 + (row % 2) * 3; x < 60; x += 6) {
      s.set(x, y, hex(roofDark));
      s.set(x + 1, y + 1, hex(roofDark));
      s.set(x + 2, y + 1, hex(roofDark));
      s.set(x + 3, y, hex(roofDark));
    }
  }
  s.rect(10, 10, 30, 2, hex(roofLight));
  s.rect(8, 12, 4, 1, hex(roofLight));
  // windows with shutters
  for (const wx of [12, 42]) {
    s.rect(wx - 2, 35, 2, 10, hex("#47b955"));
    s.rect(wx + 10, 35, 2, 10, hex("#47b955"));
    s.round(wx, 35, 10, 10, 2, hex("#ffffff"));
    s.rect(wx + 1, 36, 8, 8, hex("#6fd0f0"));
    s.rect(wx + 1, 36, 3, 3, hex("#c6f6ff"));
    s.rect(wx + 4, 36, 1, 8, hex("#ffffff"));
    s.rect(wx + 1, 39, 8, 1, hex("#ffffff"));
    s.rect(wx - 1, 45, 12, 2, hex("#ff8fb1"));
  }
  // door
  s.round(27, 38, 10, 20, 4, hex("#8a4a2a"));
  s.rect(28, 50, 8, 8, hex("#8a4a2a"));
  s.rect(31, 40, 1, 18, hex("#6a3420"));
  s.set(34, 49, hex("#ffcf3a"));
  s.rect(25, 57, 14, 1, hex("#b8743a"));
  s.outline();
  return s;
}

function fence(vertical) {
  const s = new Sprite(16, 16);
  const wood = hex("#d99b58");
  const dark = hex("#8a5530");
  if (vertical) {
    s.rect(6, 0, 4, 16, wood);
    s.rect(9, 0, 1, 16, dark);
    s.rect(5, 3, 6, 2, wood);
    s.rect(5, 11, 6, 2, wood);
  } else {
    s.rect(0, 5, 16, 2, wood);
    s.rect(0, 10, 16, 2, wood);
    s.rect(0, 11, 16, 1, dark);
    s.round(2, 2, 4, 12, 1, wood);
    s.round(10, 2, 4, 12, 1, wood);
    s.rect(5, 4, 1, 10, dark);
    s.rect(13, 4, 1, 10, dark);
  }
  s.outline();
  return s;
}

function wall(vertical) {
  const s = new Sprite(16, 16);
  s.rect(0, 0, 16, 16, hex("#9aa0b4"));
  for (let y = 0; y < 16; y += 4) {
    s.rect(0, y + 3, 16, 1, hex("#6b6f82"));
    const off = (y / 4) % 2 ? 4 : 0;
    for (let x = off; x < 16; x += 8) s.rect(x, y, 1, 3, hex("#6b6f82"));
  }
  s.rect(0, 0, 16, 1, hex("#c8cddc"));
  if (vertical) s.rect(0, 0, 1, 16, hex("#c8cddc"));
  return s;
}

function lanternPost() {
  const s = new Sprite(12, 30);
  s.rect(5, 10, 2, 19, hex("#5a3418"));
  s.rect(3, 27, 6, 2, hex("#5a3418"));
  s.round(2, 2, 8, 9, 2, hex("#3a2418"));
  s.round(3, 3, 6, 7, 2, hex("#ffe14a"));
  s.rect(4, 4, 2, 2, hex("#fff8c0"));
  s.rect(4, 0, 4, 2, hex("#3a2418"));
  s.outline();
  return s;
}

function chest(open) {
  const s = new Sprite(18, 16);
  s.round(1, 6, 16, 9, 2, hex("#a8642e"));
  s.rect(1, 12, 16, 3, hex("#7a4420"));
  if (open) {
    s.round(1, 0, 16, 6, 3, hex("#7a4420"));
    s.rect(3, 6, 12, 3, hex("#ffe14a"));
    s.set(5, 6, hex("#ffffff"));
    s.set(11, 7, hex("#fff8c0"));
  } else {
    s.round(1, 1, 16, 7, 3, hex("#c47c3e"));
    s.rect(1, 6, 16, 1, hex("#7a4420"));
    s.rect(3, 2, 12, 1, hex("#e0a060"));
  }
  s.rect(4, 1, 2, 14, hex("#ffcf3a"));
  s.rect(12, 1, 2, 14, hex("#ffcf3a"));
  s.round(7, 6, 4, 5, 1, hex("#ffcf3a"));
  s.set(8, 8, hex("#5a3418"));
  s.outline();
  return s;
}

function crate() {
  const s = new Sprite(16, 16);
  s.round(1, 1, 14, 14, 1, hex("#d99b58"));
  s.rect(1, 1, 14, 2, hex("#efb874"));
  s.rect(1, 13, 14, 2, hex("#a8642e"));
  for (let i = 2; i < 14; i += 1) s.set(i, i, hex("#a8642e"));
  s.outline();
  return s;
}

function barrel() {
  const s = new Sprite(14, 16);
  s.round(1, 1, 12, 14, 4, hex("#c47c3e"));
  s.rect(1, 4, 12, 2, hex("#6b6f82"));
  s.rect(1, 11, 12, 2, hex("#6b6f82"));
  s.rect(3, 2, 2, 12, hex("#e0a060"));
  s.outline();
  return s;
}

function sigil(lit) {
  const s = new Sprite(16, 22);
  s.round(2, 2, 12, 18, 5, hex("#6b6f82"));
  s.round(3, 3, 9, 14, 4, hex("#9aa0b4"));
  const glow = lit ? hex("#7ffcff") : hex("#4a4f63");
  // wave-shaped rune: a diamond with a curl through it
  for (const [x, y] of [[8, 5], [7, 6], [9, 6], [6, 7], [10, 7], [5, 8], [11, 8], [6, 9], [10, 9], [7, 10], [9, 10], [8, 11]]) s.set(x, y, glow);
  for (const [x, y] of [[8, 7], [7, 8], [8, 9], [9, 12], [8, 13], [7, 14]]) s.set(x, y, glow);
  if (lit) s.set(8, 8, hex("#ffffff"));
  s.rect(2, 19, 12, 2, hex("#4a4f63"));
  s.outline();
  return s;
}

function banner() {
  const s = new Sprite(14, 30);
  s.rect(1, 0, 2, 30, hex("#5a3418"));
  s.rect(3, 2, 10, 16, hex("#3a62c4"));
  s.rect(3, 2, 10, 2, hex("#5a86e8"));
  for (let x = 3; x < 13; x += 1) s.set(x, 18 + ((x % 3) === 0 ? 1 : 0), hex("#3a62c4"));
  s.rect(6, 7, 4, 4, hex("#ffcf3a"));
  s.set(7, 8, hex("#fff8c0"));
  s.outline();
  return s;
}

function sloop() {
  // Top-down: bow points up.
  const s = new Sprite(30, 46);
  for (let y = 2; y < 44; y += 1) {
    const t = (y - 2) / 42;
    const half = Math.round(Math.min(11, 2 + Math.sqrt(t) * 14) - (t > 0.85 ? (t - 0.85) * 20 : 0));
    s.rect(15 - half, y, half * 2, 1, hex("#a8642e"));
    if (half > 2) s.rect(15 - half + 2, y, half * 2 - 4, 1, hex("#e0a060"));
  }
  for (let y = 10; y < 42; y += 5) s.rect(8, y, 14, 1, hex("#c47c3e"));
  // sail seen from above: a white curved band across the mast with a teal stripe
  s.round(3, 18, 24, 7, 3, hex("#ffffff"));
  s.rect(4, 21, 22, 1, hex("#1ec4d4"));
  s.rect(14, 14, 2, 18, hex("#5a3418"));
  s.round(12, 36, 6, 4, 1, hex("#ffcf3a"));
  s.outline();
  return s;
}

/** Islander drawn like the menu captain: 32x40, with an outfit palette. */
function villager(outfit) {
  const s = new Sprite(32, 40);
  const c = (h) => hex(h);
  s.rect(11, 35, 4, 3, c("#3a2418"));
  s.rect(17, 35, 4, 3, c("#3a2418"));
  for (let y = 20; y <= 34; y += 1) {
    const grow = Math.floor((y - 20) / 4);
    s.rect(9 - grow, y, 14 + grow * 2, 1, c(outfit.dress));
    s.set(22 + grow, y, c(outfit.dressDark));
  }
  s.rect(9, 27, 14, 2, c(outfit.apron));
  s.rect(6, 22, 3, 7, c(outfit.dressDark));
  s.rect(23, 22, 3, 7, c(outfit.dressDark));
  s.rect(6, 29, 3, 2, c("#f6c89f"));
  s.rect(23, 29, 3, 2, c("#f6c89f"));
  s.round(10, 9, 12, 10, 3, c(outfit.skin));
  s.rect(12, 12, 2, 3, OUTLINE);
  s.rect(18, 12, 2, 3, OUTLINE);
  s.set(12, 12, hex("#ffffff"));
  s.set(18, 12, hex("#ffffff"));
  s.set(11, 15, c("#ff9a8a"));
  s.set(20, 15, c("#ff9a8a"));
  s.rect(15, 16, 2, 1, OUTLINE);
  // headwear
  s.round(8, 3, 16, 9, 4, c(outfit.hat));
  s.rect(8, 9, 16, 2, c(outfit.hatDark));
  s.rect(11, 4, 6, 1, mix(outfit.hat, "#ffffff", 0.45));
  s.outline();
  return s;
}

// ---------------------------------------------------------------- pack
const frames = {};
for (const [biome, pal] of Object.entries(BIOMES)) {
  frames[`${biome}/grass0`] = grass(pal, 0, 1);
  frames[`${biome}/grass1`] = grass(pal, 1, 2);
  frames[`${biome}/grass2`] = grass(pal, 2, 3);
  frames[`${biome}/grass3`] = grass(pal, 3, 4);
  for (let m = 0; m < 16; m += 1) frames[`${biome}/path${m}`] = pathTile(pal, m);
  frames[`${biome}/sand`] = sand(pal, 4);
  frames[`${biome}/sand_grass`] = sandToGrass(pal);
  frames[`${biome}/water0`] = water(pal, 0);
  frames[`${biome}/water1`] = water(pal, 1);
  frames[`${biome}/shore0`] = waterToSand(pal, 0);
  frames[`${biome}/shore1`] = waterToSand(pal, 1);
  frames[`${biome}/bush`] = bush(pal);
}
Object.assign(frames, {
  plank: plank(""),
  plank_n: plank("n"),
  plank_s: plank("s"),
  palm0: palm(0),
  palm1: palm(1),
  rock: rock(),
  house_red: house("red"),
  house_blue: house("blue"),
  fence_h: fence(false),
  fence_v: fence(true),
  wall_h: wall(false),
  wall_v: wall(true),
  lantern: lanternPost(),
  chest: chest(false),
  chest_open: chest(true),
  crate: crate(),
  barrel: barrel(),
  sigil: sigil(false),
  sigil_lit: sigil(true),
  banner: banner(),
  sloop: sloop(),
  shadow_s: shadow(18, 6),
  shadow_m: shadow(28, 8),
  shadow_l: shadow(60, 12),
  dockmother: villager({ dress: "#c45a88", dressDark: "#8a3a62", apron: "#fff1d6", skin: "#f0c8a0", hat: "#fff1d6", hatDark: "#e0c8a0" }),
  fisher: villager({ dress: "#3f8a58", dressDark: "#2f6a48", apron: "#d99b58", skin: "#e0b888", hat: "#ffcf3a", hatDark: "#c48a12" }),
  marine: villager({ dress: "#2a4a78", dressDark: "#1c3358", apron: "#d8423f", skin: "#e0b888", hat: "#1c3358", hatDark: "#d8423f" }),
});

writeAtlas(OUT_DIR, "world", frames, 512);
