// Builds the open-sea atlas: public/assets/sea/sea.png + sea.json (Phaser JSON hash).
// Same chunky outlined pixel style as the island world atlas; every pixel is drawn here.
// Art is drawn at 3x in the sea scene. Run with: node scripts/build-sea-atlas.mjs
import path from "node:path";
import { OUTLINE, Sprite, hex, mix, noise, writeAtlas } from "./pixel-art.mjs";

const OUT_DIR = path.resolve("public/assets/sea");
const frames = {};

// ---------------------------------------------------------------- ocean
const DEEP = ["#1f78a3", "#1a6a93", "#2789b2", "#5fc4dc"];

function oceanTile() {
  const T = 32;
  const s = new Sprite(T, T);
  for (let y = 0; y < T; y += 1) {
    for (let x = 0; x < T; x += 1) {
      const n = noise(x, y, 7);
      s.set(x, y, hex(n < 0.18 ? DEEP[1] : n > 0.9 ? DEEP[2] : DEEP[0]));
    }
  }
  // Little wave marks: a light crest over a dark trough.
  for (const [wx, wy] of [[4, 6], [19, 12], [9, 22], [25, 27]]) {
    for (let i = 0; i < 5; i += 1) {
      const lift = i === 0 || i === 4 ? 1 : 0;
      s.set((wx + i) % T, (wy + lift) % T, hex(DEEP[3]));
      s.set((wx + i) % T, (wy + 1 + lift) % T, hex(DEEP[1]));
    }
  }
  return s;
}

function glintTile() {
  const T = 48;
  const s = new Sprite(T, T);
  const light = hex("#c9f4ff", 200);
  for (const [gx, gy, len] of [[6, 8, 3], [30, 4, 2], [18, 20, 4], [40, 28, 3], [8, 38, 2], [28, 42, 3]]) {
    for (let i = 0; i < len; i += 1) s.set(gx + i, gy, light);
  }
  return s;
}

// ---------------------------------------------------------------- islands
const ISLAND_LOOK = {
  "lantern-quay": { biome: "lantern", w: 160, h: 116, seed: 11 },
  "cinder-shoals": { biome: "cinder", w: 168, h: 122, seed: 23 },
  bellmarket: { biome: "bell", w: 180, h: 128, seed: 37 },
  glassreef: { biome: "glass", w: 172, h: 124, seed: 41 },
  "mirelight-mangrove": { biome: "mire", w: 190, h: 136, seed: 53 },
  "iron-spire": { biome: "iron", w: 196, h: 140, seed: 67 },
};

const PAL = {
  lantern: { ground: ["#5fd068", "#47b955", "#86e87c"], sand: ["#f7e2a4", "#e8c77e"], lagoon: "#52d6e0" },
  cinder: { ground: ["#6f645b", "#564c45", "#8a7f74"], sand: ["#3c3433", "#2c2524"], lagoon: "#3fb4cf" },
  bell: { ground: ["#7bd85c", "#5fbd47", "#a2ef7c"], sand: ["#f7e2a4", "#e8c77e"], lagoon: "#52d6e0" },
  glass: { ground: ["#7fe6c8", "#5ccbab", "#b2f7e4"], sand: ["#fbeaf2", "#eccfe0"], lagoon: "#6ae8f0" },
  mire: { ground: ["#4f8a42", "#3c6e33", "#6da857"], sand: ["#9c8a5a", "#7f6f45"], lagoon: "#3fb3a0" },
  iron: { ground: ["#8fa0ad", "#75868f", "#adbcc7"], sand: ["#c2b9a8", "#a69d8b"], lagoon: "#4cc3e0" },
};

/** Distance-like field: < 1 inside the island's outline. Lumpy, and different per seed. */
function blob(w, h, seed) {
  const cx = w / 2;
  const cy = h * 0.47;
  const a = [noise(1, 2, seed), noise(3, 4, seed), noise(5, 6, seed), noise(7, 8, seed)].map((v) => v * Math.PI * 2);
  return (x, y) => {
    const dx = (x - cx) / (w * 0.5);
    const dy = (y - cy) / (h * 0.5);
    const ang = Math.atan2(dy, dx);
    const wobble = 1 + 0.09 * Math.sin(ang * 2 + a[0]) + 0.07 * Math.sin(ang * 3 + a[1]) + 0.05 * Math.sin(ang * 5 + a[2]) + 0.03 * Math.sin(ang * 7 + a[3]);
    return Math.hypot(dx, dy) / wobble;
  };
}

function palm(s, x, y) {
  const trunk = hex("#9a6a3c");
  for (let i = 0; i < 7; i += 1) s.set(x + (i > 4 ? 1 : 0), y - i, trunk);
  const leaf = hex("#2f9e4a");
  const leafLight = hex("#5fd068");
  for (let i = -4; i <= 4; i += 1) {
    s.set(x + i, y - 7 + Math.floor(Math.abs(i) / 2), leaf);
    s.set(x + i, y - 8 + Math.floor(Math.abs(i) / 2), Math.abs(i) < 3 ? leafLight : leaf);
  }
  s.set(x, y - 9, leafLight);
}

function roof(s, x, y, w, color, wall = "#f4e7cf") {
  s.rect(x, y + 3, w, 4, hex(wall));
  s.rect(x + 1, y + 4, 2, 2, hex("#5a3b2a"));
  for (let j = 0; j < 4; j += 1) s.rect(x - 1 + j, y - j + 3, w + 2 - j * 2, 1, j === 3 ? mix(color, "#ffffff", 0.3) : hex(color));
}

function tower(s, x, y, h, body, cap) {
  s.rect(x, y - h, 5, h, hex(body));
  s.rect(x + 1, y - h, 1, h, mix(body, "#ffffff", 0.25));
  s.rect(x - 1, y - h - 2, 7, 2, hex(cap));
  s.set(x + 2, y - h - 3, hex(cap));
}

function rock(s, x, y, r, base) {
  s.oval(x, y, r, r * 0.7, hex(base));
  s.oval(x - r * 0.3, y - r * 0.25, r * 0.45, r * 0.3, mix(base, "#ffffff", 0.25));
}

function decorate(s, biome, w, h, inside) {
  const cx = Math.round(w / 2);
  const cy = Math.round(h * 0.47);
  const spots = [];
  for (let y = 4; y < h - 4; y += 9) {
    for (let x = 4; x < w - 4; x += 11) {
      const jx = x + Math.floor(noise(x, y, 91) * 6);
      const jy = y + Math.floor(noise(x, y, 92) * 5);
      if (inside(jx, jy) && inside(jx, jy + 4) && inside(jx - 5, jy) && inside(jx + 5, jy)) spots.push([jx, jy]);
    }
  }
  const far = (x, y, d) => Math.hypot(x - cx, y - cy) > d;
  if (biome === "lantern") {
    for (const [x, y] of spots) if (far(x, y, 30) && noise(x, y, 3) > 0.15) palm(s, x, y + 3);
    roof(s, cx - 22, cy + 4, 10, "#e5483f");
    roof(s, cx - 8, cy + 10, 10, "#2f7fd0");
    roof(s, cx + 8, cy + 3, 10, "#e5483f");
    // lighthouse on the east point
    const lx = cx + 40;
    const ly = cy + 2;
    for (let i = 0; i < 18; i += 1) s.rect(lx, ly - i, 5, 1, hex(Math.floor(i / 4) % 2 ? "#e5483f" : "#f8fafc"));
    s.rect(lx - 1, ly - 21, 7, 3, hex("#2b2f4a"));
    s.rect(lx + 1, ly - 20, 3, 1, hex("#ffe14a"));
    s.rect(lx - 1, ly - 22, 7, 1, hex("#e5483f"));
  } else if (biome === "cinder") {
    // volcano cone: lit west face, shaded east face, lava crown and rivulets
    const top = cy - 34;
    const rows = 40;
    for (let j = 0; j < rows; j += 1) {
      const half = 5 + j * 0.95;
      for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
        const lit = x < cx - half * 0.15;
        const band = noise(x >> 1, j >> 1, 5) > 0.75;
        s.set(x, top + j, hex(lit ? (band ? "#b3a397" : "#a08f83") : band ? "#3a302d" : "#4a3d39"));
      }
      s.set(Math.round(cx - half) - 1, top + j, OUTLINE);
      s.set(Math.round(cx + half), top + j, OUTLINE);
    }
    s.rect(cx - 5, top - 1, 10, 3, hex("#ff7a2e"));
    s.rect(cx - 3, top, 6, 1, hex("#ffd23f"));
    for (const [dx, drift] of [[-2, -0.25], [2, 0.3], [0, 0.05]]) {
      for (let j = 2; j < 26; j += 1) s.set(Math.round(cx + dx + drift * j), top + j, hex(j % 5 === 0 ? "#ffd23f" : "#ff5a1f"));
    }
    for (const [x, y] of spots) if (far(x, y, 40) && noise(x, y, 4) > 0.6) rock(s, x, y, 3, "#5a4f49");
    roof(s, cx + 22, cy + 14, 9, "#ff7a2e", "#a99c8e");
  } else if (biome === "bell") {
    // canal across the island
    for (let x = 0; x < w; x += 1) for (let y = cy + 6; y < cy + 10; y += 1) if (inside(x, y) && inside(x, y - 6)) s.set(x, y, hex(y === cy + 6 ? "#c6f6ff" : "#34c0e0"));
    const colors = ["#ff9a1f", "#c07bff", "#e5483f", "#2f7fd0"];
    let k = 0;
    for (const [x, y] of spots) if (far(x, y, 14) && Math.abs(y - cy - 8) > 8 && noise(x, y, 6) > 0.3) roof(s, x - 4, y - 3, 8, colors[k++ % colors.length]);
    tower(s, cx - 2, cy + 2, 22, "#d9c3a6", "#ff9a1f");
    s.rect(cx - 1, cy - 16, 3, 3, hex("#ffd23f"));
  } else if (biome === "glass") {
    for (const [x, y] of spots) {
      if (noise(x, y, 8) < 0.45) continue;
      const tall = 4 + Math.floor(noise(x, y, 9) * 8);
      const c = noise(x, y, 10) > 0.5 ? "#ff9ad5" : "#9fe6ff";
      for (let i = 0; i < tall; i += 1) s.rect(x - (i < 2 ? 1 : 0), y - i, i < 2 ? 3 : 2, 1, hex(c));
      s.set(x, y - tall, hex("#ffffff"));
    }
    roof(s, cx - 6, cy + 8, 11, "#9fe6ff", "#fbeaf2");
  } else if (biome === "mire") {
    // murky pools and mangrove canopies
    for (const [px, py, r] of [[cx - 30, cy + 8, 9], [cx + 26, cy - 10, 7], [cx + 4, cy + 18, 6]]) s.oval(px, py, r, r * 0.6, hex("#2a857a"));
    for (const [x, y] of spots) {
      if (noise(x, y, 12) < 0.3) continue;
      s.oval(x, y, 5, 4, hex("#2f6b2e"));
      s.oval(x - 1, y - 1, 3, 2, hex("#5f9e4e"));
      s.set(x - 3, y + 4, hex("#5b3f26"));
      s.set(x + 3, y + 4, hex("#5b3f26"));
    }
    roof(s, cx - 5, cy - 2, 10, "#8a6a45", "#c9b27e");
    for (const [fx, fy] of [[cx - 18, cy - 14], [cx + 12, cy + 4], [cx + 30, cy + 14]]) s.set(fx, fy, hex("#d6ff5a"));
  } else if (biome === "iron") {
    // fortress walls, corner towers and a flag
    const fw = 52;
    const fh = 30;
    const fx = cx - fw / 2;
    const fy = cy - fh / 2 - 4;
    s.rect(fx, fy, fw, fh, hex("#5f6b78"));
    s.rect(fx + 3, fy + 3, fw - 6, fh - 6, hex("#7d8a98"));
    for (let x = fx - 1; x <= fx + fw; x += 1) { s.set(x, fy - 2, OUTLINE); s.set(x, fy + fh, OUTLINE); }
    for (let y = fy - 2; y <= fy + fh; y += 1) { s.set(fx - 1, y, OUTLINE); s.set(fx + fw, y, OUTLINE); }
    s.rect(cx - 4, fy + fh - 6, 8, 6, hex("#3a2a20"));
    for (let x = fx + 6; x < fx + fw - 6; x += 8) s.rect(x, fy + fh, 3, 2, hex("#2b2f4a"));
    for (let y = fy + fh + 1; y < fy + fh + 14; y += 1) s.rect(cx - 2, y, 4, 1, hex("#a69d8b"));
    for (let x = fx; x < fx + fw; x += 3) s.set(x, fy - 1, hex("#5f6b78"));
    for (const [tx, ty] of [[fx - 2, fy + 6], [fx + fw - 3, fy + 6], [fx - 2, fy + fh + 2], [fx + fw - 3, fy + fh + 2]]) tower(s, tx, ty, 10, "#4a5561", "#2b2f4a");
    tower(s, cx - 3, cy + 2, 24, "#4a5561", "#2b2f4a");
    s.rect(cx + 2, cy - 30, 6, 4, hex("#e5483f"));
    for (const [x, y] of spots) if (far(x, y, 46) && noise(x, y, 14) > 0.55) rock(s, x, y, 3, "#75868f");
  }
}

function island(id) {
  const { biome, w, h, seed } = ISLAND_LOOK[id];
  const pal = PAL[biome];
  const s = new Sprite(w, h);
  const field = blob(w, h, seed);
  const LAND = 0.66;
  const inside = (x, y) => field(x, y) < LAND - 0.08;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = field(x, y);
      if (d >= 1) continue;
      if (d > 0.9) {
        if ((x + y) % 2 === 0) s.set(x, y, hex(pal.lagoon, 110));
      } else if (d > LAND + 0.08) {
        s.set(x, y, hex(pal.lagoon, d > 0.82 ? 140 : 175));
      } else if (d > LAND + 0.04) {
        if (noise(x, y, seed + 1) > 0.25) s.set(x, y, hex("#e9fbff"));
        else s.set(x, y, hex(pal.lagoon, 190));
      } else if (d > LAND - 0.08) {
        // a darker lip where the beach meets the water on the south side reads as a low cliff
        const lip = field(x, y + 1) > LAND - 0.08 + 0.04 && field(x, y - 2) < LAND;
        s.set(x, y, hex(lip || noise(x >> 1, y >> 1, seed + 2) > 0.85 ? pal.sand[1] : pal.sand[0]));
      } else {
        const n = noise(x >> 1, y >> 1, seed + 3);
        s.set(x, y, hex(n < 0.12 ? pal.ground[1] : n > 0.92 ? pal.ground[2] : pal.ground[0]));
        if (field(x, y + 1) >= LAND - 0.08) s.set(x, y, hex(pal.ground[1]));
      }
    }
  }
  decorate(s, biome, w, h, inside);
  // The pier the ship docks at, out of the south beach.
  const px = Math.round(w / 2) - 2;
  let py = h - 1;
  while (py > 0 && field(px, py) > LAND - 0.02) py -= 1;
  for (let y = py - 2; y < Math.min(h - 6, py + 16); y += 1) {
    s.rect(px, y, 5, 1, hex(y % 3 === 0 ? "#7a4f2c" : "#a5703f"));
  }
  for (const x of [px - 1, px + 5]) for (let y = py + 2; y < Math.min(h - 6, py + 16); y += 4) s.set(x, y, hex("#5a3b2a"));
  return s;
}

for (const id of Object.keys(ISLAND_LOOK)) frames[`island_${id}`] = island(id);

// ---------------------------------------------------------------- ships (pointing up)
function ship(look) {
  const W = 20;
  const H = 32;
  const s = new Sprite(W, H);
  const cx = W / 2;
  for (let y = 2; y < H - 2; y += 1) {
    const t = (y - 2) / (H - 4);
    const half = t < 0.3 ? 1.5 + t * 22 : t > 0.88 ? 7 - (t - 0.88) * 18 : 8;
    const x0 = Math.round(cx - half);
    const x1 = Math.round(cx + half);
    for (let x = x0; x < x1; x += 1) {
      const edge = x === x0 || x === x1 - 1;
      s.set(x, y, hex(edge ? look.hullEdge : (y % 3 === 0 ? look.deckDark : look.deck)));
    }
  }
  // cannons on both sides
  for (const y of [12, 17, 22]) {
    s.set(1, y, hex("#2b2f4a"));
    s.set(W - 2, y, hex("#2b2f4a"));
  }
  // two square sails seen from above, bellied forward
  for (const [y, half] of [[9, 9], [19, 8]]) {
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x += 1) {
      const belly = Math.abs(x + 0.5 - cx) < half * 0.6 ? 1 : 0;
      s.set(x, y - belly, hex(look.sail));
      s.set(x, y + 1 - belly, hex(look.sail));
      s.set(x, y + 2 - belly, hex(look.sailShade));
    }
    s.set(Math.round(cx) - 1, y, hex(look.emblem));
    s.set(Math.round(cx), y, hex(look.emblem));
  }
  // mast tops and a pennant at the bow
  s.set(Math.round(cx) - 1, 14, hex("#5a3b2a"));
  s.set(Math.round(cx), 14, hex("#5a3b2a"));
  s.rect(Math.round(cx), 0, 1, 3, hex("#5a3b2a"));
  s.rect(Math.round(cx) + 1, 0, 3, 2, hex(look.flag));
  s.outline(OUTLINE);
  return s;
}

frames.ship_player = ship({ deck: "#c08a4e", deckDark: "#a5703f", hullEdge: "#7a4f2c", sail: "#fff6e0", sailShade: "#e0d2b0", emblem: "#22b8cf", flag: "#ffd23f" });
frames.ship_marine = ship({ deck: "#9aa8b8", deckDark: "#7d8a98", hullEdge: "#2b3a55", sail: "#e8f0ff", sailShade: "#b9c6dd", emblem: "#2f5fd0", flag: "#2f5fd0" });
frames.ship_hunter = ship({ deck: "#4a3f3c", deckDark: "#352c2a", hullEdge: "#1b1035", sail: "#d23b3b", sailShade: "#9e2525", emblem: "#f8fafc", flag: "#111111" });

// ---------------------------------------------------------------- props
function floatingCrate(frame) {
  const s = new Sprite(16, 16);
  const ry = frame ? 12 : 13;
  for (let x = 1; x < 15; x += 1) if ((x + frame) % 3 !== 0) s.set(x, ry, hex("#c9f4ff", 220));
  s.rect(3, 3 + frame, 10, 9, hex("#b07a43"));
  s.rect(3, 3 + frame, 10, 1, hex("#d9a066"));
  s.rect(3, 7 + frame, 10, 1, hex("#7a4f2c"));
  s.rect(7, 3 + frame, 1, 9, hex("#7a4f2c"));
  s.outline(OUTLINE);
  return s;
}

function floatingBottle(frame) {
  const s = new Sprite(14, 14);
  for (let x = 1; x < 13; x += 1) if ((x + frame) % 3 !== 1) s.set(x, 11, hex("#c9f4ff", 220));
  for (let i = 0; i < 7; i += 1) s.rect(3 + i, 7 - Math.floor(i / 2) + frame, 2, 2, hex(i > 4 ? "#f4e7cf" : "#4fd1a5"));
  s.set(5, 7 + frame, hex("#c9fff0"));
  s.outline(OUTLINE);
  return s;
}

function seaRock(variant) {
  const s = new Sprite(22, 16);
  for (let x = 0; x < 22; x += 1) for (let y = 9; y < 15; y += 1) {
    const d = Math.hypot((x - 11) / 11, (y - 11.5) / 3.5);
    if (d < 1 && d > 0.7 && noise(x, y, variant) > 0.3) s.set(x, y, hex("#e9fbff"));
  }
  const base = ["#5f6b78", "#6f645b", "#75868f"][variant];
  s.oval(11, 9, 7 - variant, 5, hex(base));
  s.oval(9, 7, 3, 2, mix(base, "#ffffff", 0.3));
  if (variant === 1) s.rect(10, 4, 2, 1, hex("#5fd068"));
  return s;
}

function foam(size) {
  const s = new Sprite(8, 8);
  const r = [1.5, 2.5, 3.5][size];
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) {
    const d = Math.hypot(x + 0.5 - 4, y + 0.5 - 4);
    if (d < r && (size < 2 || d > r - 1.4 || (x + y) % 2 === 0)) s.set(x, y, hex("#e9fbff", size === 2 ? 170 : 230));
  }
  return s;
}

frames.crate_float0 = floatingCrate(0);
frames.crate_float1 = floatingCrate(1);
frames.bottle_float0 = floatingBottle(0);
frames.bottle_float1 = floatingBottle(1);
for (let v = 0; v < 3; v += 1) frames[`sea_rock${v}`] = seaRock(v);
for (let v = 0; v < 3; v += 1) frames[`foam${v}`] = foam(v);
frames.ocean = oceanTile();
frames.ocean_glint = glintTile();

writeAtlas(OUT_DIR, "sea", frames, 1024);
