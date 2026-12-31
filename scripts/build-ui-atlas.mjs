// Builds the party UI texture atlas: public/assets/ui/party-ui.png + party-ui.json (Phaser JSON hash).
// Every pixel is drawn here, so the art is original. Run with: npm run atlas
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const OUT_DIR = path.resolve("public/assets/ui");

const hex = (h, a = 255) => {
  const n = Number.parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};

const OUTLINE = hex("#1b1035");

class Sprite {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = Array.from({ length: w * h }, () => null);
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.set(x + i, y + j, c);
  }
  // Rounded rectangle with pixel-stepped corners of radius r.
  round(x, y, w, h, r, c) {
    for (let j = 0; j < h; j += 1) {
      let inset = 0;
      const fromEdge = Math.min(j, h - 1 - j);
      if (fromEdge < r) {
        const d = r - fromEdge - 0.5;
        inset = Math.round(r - Math.sqrt(Math.max(0, r * r - d * d)));
      }
      for (let i = inset; i < w - inset; i += 1) this.set(x + i, y + j, c);
    }
  }
  // 1 px dark outline around every opaque pixel (4-neighbour), for the chunky sticker look.
  outline(c = OUTLINE) {
    const add = [];
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
      }
    }
    for (const [x, y] of add) this.set(x, y, c);
  }
}

// ---------------------------------------------------------------- buttons
// 24x26: 2 px outline, soft two-step top shine, face, a blend row, then a 3 px darker lip
// (the raised edge). Big corner radius and extra colour steps keep the shapes smooth.
const BUTTON_COLORS = {
  green: { shine: "#b6ff9a", face: "#3fd34a", lip: "#1d8a33" },
  orange: { shine: "#ffe0a3", face: "#ff9a1f", lip: "#b8540a" },
  purple: { shine: "#e6c2ff", face: "#9b4dff", lip: "#5b23b0" },
  blue: { shine: "#b3ecff", face: "#2f9bff", lip: "#1659b8" },
  gray: { shine: "#d6d3e6", face: "#7d7896", lip: "#4a4563" },
};

// Mix two #rrggbb colours; t = 0 gives a, 1 gives b.
function mix(a, b, t) {
  const [ar, ag, ab] = hex(a);
  const [br, bg, bb] = hex(b);
  const c = [ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t].map((v) => Math.round(v));
  return [c[0], c[1], c[2], 255];
}

function button(colors) {
  const s = new Sprite(24, 26);
  s.round(0, 0, 24, 26, 8, OUTLINE);
  s.round(2, 2, 20, 22, 6, hex(colors.lip));
  s.round(2, 2, 20, 20, 6, mix(colors.face, colors.lip, 0.5));
  s.round(2, 2, 20, 18, 6, hex(colors.face));
  s.round(4, 3, 16, 4, 2, mix(colors.shine, colors.face, 0.55));
  s.round(5, 3, 14, 2, 1, hex(colors.shine));
  return s;
}

function buttonShadow() {
  const s = new Sprite(24, 26);
  s.round(0, 0, 24, 26, 8, hex("#0b0620", 90));
  return s;
}

// ---------------------------------------------------------------- panel
// 24x24 deep purple-blue, slightly see-through, chunky light rim.
function panel() {
  const s = new Sprite(24, 24);
  s.round(0, 0, 24, 24, 8, OUTLINE);
  s.round(2, 2, 20, 20, 6, hex("#6f5cf0"));
  s.round(3, 3, 18, 18, 5, hex("#8f80ff"));
  s.round(3, 4, 18, 17, 5, hex("#6f5cf0"));
  s.round(4, 5, 16, 15, 4, hex("#1c1554", 235));
  s.round(5, 6, 14, 13, 3, hex("#2b2477", 214));
  return s;
}

function ribbon() {
  const s = new Sprite(24, 16);
  s.round(0, 0, 24, 16, 6, OUTLINE);
  s.round(2, 2, 20, 12, 4, hex("#ff4f7b"));
  s.rect(4, 2, 16, 2, hex("#ff9fb6"));
  s.rect(3, 11, 18, 2, hex("#c42456"));
  return s;
}

// ---------------------------------------------------------------- icons (12x12, white glyph + outline)
const W = hex("#ffffff");
function glyph(rows) {
  const s = new Sprite(14, 14);
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && s.set(x + 1, y + 1, W)));
  s.outline();
  return s;
}

const ICON_MUSIC = glyph([
  "....######..",
  "....######..",
  "....#....#..",
  "....#....#..",
  "....#....#..",
  "....#....#..",
  "....#....#..",
  "..###..###..",
  ".####.####..",
  ".####.####..",
  "..##...##...",
  "............",
]);
const ICON_SOUND = glyph([
  "............",
  ".....#...#..",
  "....##....#.",
  "...###..#.#.",
  "######.#..#.",
  "######.#..#.",
  "######.#..#.",
  "######.#..#.",
  "...###..#.#.",
  "....##....#.",
  ".....#...#..",
  "............",
]);
const ICON_VIBRATE = glyph([
  "...######...",
  "...#....#...",
  "#..#....#..#",
  "#..#....#..#",
  ".#.#....#.#.",
  "#..#....#..#",
  "#..#....#..#",
  ".#.#....#.#.",
  "#..#....#..#",
  "...#....#...",
  "...######...",
  "............",
]);

function slash() {
  const s = new Sprite(14, 14);
  for (let i = 1; i < 13; i += 1) {
    s.set(i, i, hex("#ff3b5c"));
    s.set(i + 1, i, hex("#ff3b5c"));
  }
  s.outline();
  return s;
}

// ---------------------------------------------------------------- particles and reward star
function sparkle() {
  const s = new Sprite(9, 9);
  const Y = hex("#fff3a0");
  s.rect(4, 1, 1, 7, Y);
  s.rect(1, 4, 7, 1, Y);
  s.rect(3, 3, 3, 3, Y);
  s.set(4, 4, W);
  s.outline();
  return s;
}

function puff() {
  const s = new Sprite(8, 8);
  s.round(1, 1, 6, 6, 2, W);
  s.outline(hex("#1b1035", 160));
  return s;
}

function star() {
  const s = new Sprite(17, 17);
  const rows = [
    "........#........",
    ".......###.......",
    ".......###.......",
    "......#####......",
    "#################",
    ".###############.",
    "..#############..",
    "...###########...",
    "....#########....",
    "....#########....",
    "...###########...",
    "...#####.#####...",
    "..####.....####..",
    "..###.......###..",
    ".##...........##.",
    "................",
  ];
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== "#") return;
      s.set(x, y + 1, y < 6 ? hex("#fff3a0") : y < 11 ? hex("#ffd21f") : hex("#f0a010"));
    }),
  );
  s.outline();
  return s;
}

function shadowOval() {
  const s = new Sprite(28, 8);
  s.round(0, 0, 28, 8, 4, hex("#0b0620", 90));
  return s;
}

// ---------------------------------------------------------------- hero: the captain, 32x40, 4 idle frames
const C = {
  hatDark: hex("#8a1f2e"),
  hat: hex("#d63a46"),
  hatShine: hex("#ff7b7b"),
  gold: hex("#ffcf3a"),
  goldDark: hex("#c48a12"),
  skin: hex("#f6c89f"),
  skinShade: hex("#d9966b"),
  hair: hex("#3a2418"),
  eye: hex("#1b1035"),
  teal: hex("#1ec4d4"),
  tealDark: hex("#148ea0"),
  tealDeep: hex("#0d5f70"),
  shirt: hex("#fff7e6"),
  belt: hex("#5a3418"),
  pants: hex("#2a3a5c"),
  pantsDark: hex("#1b2640"),
  boot: hex("#3a2418"),
  bootShine: hex("#6a4428"),
  blade: hex("#e8f0f8"),
  bladeDark: hex("#8a98b0"),
  feather: hex("#ffffff"),
  featherTip: hex("#9fe6ff"),
  cheek: hex("#ff9a8a"),
};

function hero(frame) {
  const s = new Sprite(32, 40);
  const b = frame === 1 || frame === 2 ? 1 : 0; // breathing bob for the upper body
  const sway = frame === 2 ? 1 : frame === 3 ? -1 : 0;

  // boots and legs stay planted
  s.rect(10, 35, 5, 3, C.boot);
  s.rect(17, 35, 5, 3, C.boot);
  s.rect(10, 35, 2, 1, C.bootShine);
  s.rect(17, 35, 2, 1, C.bootShine);
  s.rect(11, 31, 4, 4, C.pants);
  s.rect(17, 31, 4, 4, C.pants);
  s.rect(14, 31, 1, 4, C.pantsDark);
  s.rect(20, 31, 1, 4, C.pantsDark);

  // long coat, flaring at the hem; the tails sway a pixel
  for (let y = 20; y <= 33; y += 1) {
    const grow = Math.floor((y - 20) / 5);
    const tail = y >= 31 ? sway : 0;
    const x0 = 9 - grow + tail;
    const x1 = 22 + grow + tail;
    s.rect(x0, y + b * (y < 31 ? 1 : 0), x1 - x0 + 1, 1, C.teal);
    s.set(x1, y + b * (y < 31 ? 1 : 0), C.tealDark);
    s.set(x1 - 1, y + b * (y < 31 ? 1 : 0), C.tealDark);
  }
  s.rect(15 + sway, 30 + b, 2, 4 - b, C.tealDeep); // split between the coat tails
  // shirt V and gold buttons
  s.rect(14, 21 + b, 4, 2, C.shirt);
  s.rect(15, 23 + b, 2, 2, C.shirt);
  for (const y of [24, 27]) {
    s.set(12, y + b, C.gold);
    s.set(19, y + b, C.gold);
  }
  // sash with buckle
  s.rect(9, 28 + b, 14, 2, C.gold);
  s.rect(9, 29 + b, 14, 1, C.goldDark);
  s.rect(14, 28 + b, 4, 2, C.belt);
  s.rect(15, 28 + b, 2, 1, C.gold);

  // left arm resting on the hip
  s.rect(6, 22 + b, 3, 6, C.tealDark);
  s.rect(6, 22 + b, 1, 6, C.tealDeep);
  s.rect(6, 28 + b, 3, 2, C.skin);

  // right arm raised, holding the cutlass up
  s.rect(22, 20 + b, 3, 3, C.tealDark);
  s.rect(23, 17 + b, 3, 4, C.tealDark);
  s.rect(25, 17 + b, 1, 4, C.tealDeep);
  // cutlass: blade, guard, grip in hand
  s.rect(24, 1 + b, 2, 11, C.blade);
  s.rect(25, 2 + b, 1, 10, C.bladeDark);
  s.set(24, 0 + b, C.blade);
  s.rect(21, 12 + b, 8, 1, C.gold);
  s.rect(21, 13 + b, 8, 1, C.goldDark);
  s.rect(23, 14 + b, 4, 3, C.skin);
  s.rect(26, 14 + b, 1, 3, C.skinShade);

  // head
  s.round(10, 9 + b, 12, 10, 3, C.skin);
  s.rect(20, 11 + b, 1, 6, C.skinShade);
  s.rect(12, 18 + b, 8, 1, C.skinShade);
  s.rect(9, 10 + b, 2, 5, C.hair);
  s.rect(21, 10 + b, 2, 5, C.hair);
  if (frame === 3) {
    s.rect(12, 14 + b, 2, 1, C.eye);
    s.rect(18, 14 + b, 2, 1, C.eye);
  } else {
    s.rect(12, 12 + b, 2, 3, C.eye);
    s.rect(18, 12 + b, 2, 3, C.eye);
    s.set(12, 12 + b, W);
    s.set(18, 12 + b, W);
  }
  s.set(11, 15 + b, C.cheek);
  s.set(20, 15 + b, C.cheek);
  // grin
  s.set(14, 16 + b, C.eye);
  s.rect(15, 17 + b, 2, 1, C.eye);
  s.set(17, 16 + b, C.eye);

  // tricorn hat
  s.round(9, 2 + b, 14, 7, 3, C.hat);
  s.rect(11, 3 + b, 6, 1, C.hatShine);
  s.rect(9, 7 + b, 14, 1, C.gold);
  s.rect(5, 8 + b, 22, 2, C.hatDark);
  s.rect(4, 7 + b, 2, 2, C.hatDark);
  s.rect(26, 7 + b, 2, 2, C.hatDark);
  // feather plume, swaying at the top
  s.rect(7, 3 + b, 2, 4, C.feather);
  s.rect(6 + sway, 1 + b, 2, 2, C.feather);
  s.set(6 + sway, 0 + b, C.featherTip);
  s.set(8, 6 + b, C.featherTip);

  s.outline();
  return s;
}

// ---------------------------------------------------------------- pack into one atlas
const frames = {
  btn_green: button(BUTTON_COLORS.green),
  btn_orange: button(BUTTON_COLORS.orange),
  btn_purple: button(BUTTON_COLORS.purple),
  btn_blue: button(BUTTON_COLORS.blue),
  btn_gray: button(BUTTON_COLORS.gray),
  btn_shadow: buttonShadow(),
  panel: panel(),
  ribbon: ribbon(),
  icon_music: ICON_MUSIC,
  icon_sound: ICON_SOUND,
  icon_vibrate: ICON_VIBRATE,
  icon_off: slash(),
  sparkle: sparkle(),
  puff: puff(),
  star: star(),
  shadow_oval: shadowOval(),
  hero_0: hero(0),
  hero_1: hero(1),
  hero_2: hero(2),
  hero_3: hero(3),
};

const ATLAS_W = 128;
const PAD = 2;
let cx = PAD;
let cy = PAD;
let rowH = 0;
const placed = {};
for (const [name, s] of Object.entries(frames)) {
  if (cx + s.w + PAD > ATLAS_W) {
    cx = PAD;
    cy += rowH + PAD;
    rowH = 0;
  }
  placed[name] = { x: cx, y: cy, s };
  cx += s.w + PAD;
  rowH = Math.max(rowH, s.h);
}
const ATLAS_H = 2 ** Math.ceil(Math.log2(cy + rowH + PAD));

const png = new PNG({ width: ATLAS_W, height: ATLAS_H });
png.data.fill(0);
const json = { frames: {}, meta: { image: "party-ui.png", size: { w: ATLAS_W, h: ATLAS_H }, scale: "1" } };
for (const [name, { x, y, s }] of Object.entries(placed)) {
  for (let j = 0; j < s.h; j += 1) {
    for (let i = 0; i < s.w; i += 1) {
      const c = s.get(i, j);
      if (!c) continue;
      const o = ((y + j) * ATLAS_W + (x + i)) * 4;
      png.data[o] = c[0];
      png.data[o + 1] = c[1];
      png.data[o + 2] = c[2];
      png.data[o + 3] = c[3];
    }
  }
  json.frames[name] = {
    frame: { x, y, w: s.w, h: s.h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w: s.w, h: s.h },
    sourceSize: { w: s.w, h: s.h },
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, "party-ui.png"), PNG.sync.write(png));
fs.writeFileSync(path.join(OUT_DIR, "party-ui.json"), `${JSON.stringify(json, null, 1)}\n`);
console.log(`party-ui atlas ${ATLAS_W}x${ATLAS_H}, ${Object.keys(frames).length} frames`);
