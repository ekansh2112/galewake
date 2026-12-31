// Art for island encounters: monsters (2 walk frames each), dens, trial objects,
// strongbox and key, the wanted-poster board and plank bridges. Drawn at 1 art px = 3 game px.
import { OUTLINE, Sprite, hex, mix } from "./pixel-art.mjs";

const MONSTER_LOOK = {
  crab: { body: "#ff5a3a", dark: "#b8321e", light: "#ffb08a", eye: "#ffffff" },
  slime: { body: "#ff7a2e", dark: "#c43a14", light: "#ffd23f", eye: "#1b1035" },
  rat: { body: "#9a8478", dark: "#6a5448", light: "#d8c4b4", eye: "#ff4f4f" },
  shardcrab: { body: "#8ef7ff", dark: "#2ca8c8", light: "#ffffff", eye: "#1b1035" },
  bogling: { body: "#6fae4e", dark: "#3f6e2c", light: "#d6ff5a", eye: "#ffe14a" },
  hound: { body: "#7d8a98", dark: "#4a5561", light: "#c8d2dc", eye: "#ff3a3a" },
};

/** Monsters: 22x18 art px. Frame 1 squashes and shifts the legs for a walk cycle. */
export function monster(kind, frame) {
  const o = MONSTER_LOOK[kind];
  const s = new Sprite(22, 18);
  const c = hex;
  const f = frame;
  if (kind === "crab" || kind === "shardcrab") {
    s.round(4, 6 + f, 14, 9 - f, 3, c(o.body));
    s.rect(6, 7 + f, 10, 2, c(o.light));
    // claws raised, snapping on frame 1
    s.round(0, 1 + f * 2, 6, 6, 2, c(o.body));
    s.round(16, 3 - f * 2 + 2, 6, 6, 2, c(o.body));
    s.set(2, 2 + f * 2, c(o.dark));
    s.set(19, 4, c(o.dark));
    for (const x of [5, 8, 13, 16]) s.rect(x, 15, 1, 2 + ((x + f) % 2), c(o.dark));
    s.rect(8, 4 + f, 2, 3, c(o.eye));
    s.rect(12, 4 + f, 2, 3, c(o.eye));
    s.set(8, 5 + f, c("#1b1035"));
    s.set(13, 5 + f, c("#1b1035"));
    if (kind === "shardcrab") for (const [x, y] of [[7, 6], [11, 5], [15, 6]]) s.rect(x, y + f - 2, 1, 3, c("#ffffff"));
  } else if (kind === "slime" || kind === "bogling") {
    const top = 4 + f * 2;
    s.round(2, top, 18, 17 - top, 6, c(o.body));
    s.round(4, top + 1, 8, 4, 2, c(o.light));
    s.rect(2, 14, 18, 3, c(o.dark));
    s.rect(6, top + 5, 3, 3, c(o.eye));
    s.rect(13, top + 5, 3, 3, c(o.eye));
    s.set(7, top + 6, c(kind === "slime" ? "#ffffff" : "#1b1035"));
    s.set(14, top + 6, c(kind === "slime" ? "#ffffff" : "#1b1035"));
    if (kind === "slime") for (const [x, y] of [[9, top - 1], [14, top]]) s.rect(x, y, 2, 2, c("#ffd23f"));
    if (kind === "bogling") s.rect(9, top + 9, 4, 2, c("#1b1035")), s.rect(0, top + 6, 3, 2, c(o.body)), s.rect(19, top + 6, 3, 2, c(o.body));
  } else {
    // four-legged: rat or iron hound, side view facing right
    s.round(3, 6, 14, 8, 3, c(o.body));
    s.rect(4, 6, 12, 2, c(o.light));
    s.round(14, 3, 7, 7, 2, c(o.body));
    s.rect(20, 6, 2, 2, c(o.dark));
    s.rect(17, 5, 2, 2, c(o.eye));
    s.rect(15, 1, 2, 3, c(o.dark));
    if (kind === "rat") {
      for (let i = 0; i < 4; i += 1) s.set(2 - Math.floor(i / 2), 10 + i, c("#ff9a8a"));
    } else {
      s.rect(0, 7, 3, 2, c(o.dark));
      for (const x of [6, 10]) s.rect(x, 8, 2, 1, c("#ff7a2e"));
    }
    const legs = f ? [4, 8, 12, 15] : [5, 7, 13, 14];
    legs.forEach((x, i) => s.rect(x, 14, 2, 3 - (i % 2) * f, c(o.dark)));
  }
  s.outline();
  return s;
}

const DEN_LOOK = {
  crab: ["#b4b8c9", "#7d8296"],
  slime: ["#4a3f3c", "#2c2524"],
  rat: ["#a8865c", "#6c5034"],
  shardcrab: ["#dcc6d8", "#a890a8"],
  bogling: ["#6c5034", "#3a2418"],
  hound: ["#5f6b78", "#3a434d"],
};

/** A monster den: a rocky mound with a dark burrow. 36x26. */
export function den(kind, broken) {
  const [rock, dark] = DEN_LOOK[kind];
  const s = new Sprite(36, 26);
  s.oval(18, 16, 17, 10, hex(dark));
  s.oval(18, 14, 16, 10, hex(rock));
  s.oval(12, 9, 6, 4, hex(mix(rock, "#ffffff", 0.3).slice(0, 3).reduce((a, v) => a + v.toString(16).padStart(2, "0"), "#")));
  if (!broken) {
    s.oval(18, 17, 7, 5, hex("#1b1035"));
    s.rect(15, 15, 2, 2, hex("#ff4f4f"));
    s.rect(20, 15, 2, 2, hex("#ff4f4f"));
    if (kind === "hound") s.rect(4, 4, 28, 2, hex("#3a434d")), s.rect(6, 2, 2, 6, hex("#3a434d")), s.rect(28, 2, 2, 6, hex("#3a434d"));
  } else {
    s.rect(8, 12, 20, 3, hex(dark));
    for (const [x, y] of [[6, 20], [26, 21], [16, 23]]) s.round(x, y, 5, 3, 1, hex(rock));
  }
  s.outline();
  return s;
}

/** Storm beacon: a stone brazier on a post. Lit has a tall flame. 16x30 */
export function beacon(lit) {
  const s = new Sprite(16, 32);
  s.rect(6, 14, 4, 16, hex("#6b6f82"));
  s.rect(3, 28, 10, 3, hex("#4a4f63"));
  s.round(1, 10, 14, 6, 2, hex("#8a8fa3"));
  s.rect(2, 10, 12, 2, hex("#b4b8c9"));
  if (lit) {
    s.oval(8, 7, 6, 6, hex("#ff7a2e"));
    s.oval(8, 7, 4, 5, hex("#ffd23f"));
    s.oval(8, 8, 2, 3, hex("#ffffff"));
    s.rect(7, 0, 2, 2, hex("#ffd23f"));
  } else {
    s.rect(4, 8, 8, 2, hex("#3a2418"));
  }
  s.outline();
  return s;
}

/** Market bell on a wooden frame. 22x30 */
export function bell(rung) {
  const s = new Sprite(22, 30);
  s.rect(1, 2, 2, 27, hex("#8a5530"));
  s.rect(19, 2, 2, 27, hex("#8a5530"));
  s.rect(0, 1, 22, 3, hex("#a8642e"));
  const sway = rung ? 2 : 0;
  s.round(6 + sway, 6, 10, 12, 4, hex("#ffcf3a"));
  s.rect(5 + sway, 15, 12, 3, hex("#c48a12"));
  s.rect(8 + sway, 7, 2, 6, hex("#fff3b0"));
  s.rect(10 + sway, 18, 2, 2, hex("#5a3418"));
  s.rect(10, 4, 2, 3, hex("#5a3418"));
  if (rung) for (const [x, y] of [[2, 10], [19, 12], [4, 20]]) s.set(x, y, hex("#ffffff"));
  s.outline();
  return s;
}

/** Cinder altar: a basalt block with glowing runes. 30x22 */
export function altar(awake) {
  const s = new Sprite(30, 22);
  s.round(1, 6, 28, 15, 2, hex("#352c2a"));
  s.round(3, 3, 24, 6, 2, hex("#4a3f3c"));
  const glow = hex(awake ? "#ffd23f" : "#ff7a2e");
  for (let x = 6; x < 25; x += 4) s.rect(x, 12, 2, 4, glow);
  s.rect(4, 18, 22, 1, hex("#6a5a55"));
  if (awake) s.oval(15, 4, 5, 3, hex("#ff7a2e")), s.oval(15, 3, 3, 2, hex("#ffd23f"));
  s.outline();
  return s;
}

/** Steam vent crack: calm, glowing (about to blow). 20x12 */
export function vent(hot) {
  const s = new Sprite(20, 12);
  s.oval(10, 6, 9, 5, hex("#2c2524"));
  const c = hex(hot ? "#ffd23f" : "#ff7a2e");
  for (const [x, y, w] of [[4, 5, 4], [7, 6, 6], [12, 5, 4], [9, 3, 2], [10, 8, 2]]) s.rect(x, y, w, 1, c);
  s.outline(hex("#1b1035", 160));
  return s;
}

/** Will-o-wisp: a glowing teal flame. 2 frames. 10x14 */
export function wisp(frame) {
  const s = new Sprite(10, 14);
  s.oval(5, 9, 4, 4, hex("#3ae8c8", 200));
  s.oval(5, 8 - frame, 3, 4, hex("#9ffff0"));
  s.oval(5, 9, 1.5, 2, hex("#ffffff"));
  s.rect(4 + frame, 1, 1, 3, hex("#9ffff0"));
  return s;
}

/** Shore cannon on a wooden carriage; spiked has a nail in the touch-hole and a bent barrel. 30x20 */
export function cannon(spiked) {
  const s = new Sprite(30, 20);
  s.round(3, 11, 20, 6, 1, hex("#8a5530"));
  s.round(4, 15, 6, 5, 2, hex("#3a2418"));
  s.round(16, 15, 6, 5, 2, hex("#3a2418"));
  s.round(1, 4, 26, 8, 3, hex(spiked ? "#4a4f63" : "#2a3038"));
  s.rect(25, 5, 4, 6, hex("#1b1035"));
  s.rect(4, 5, 18, 1, hex("#7d8a98"));
  if (spiked) s.rect(9, 0, 2, 6, hex("#ffcf3a")), s.rect(8, 0, 4, 1, hex("#ffcf3a"));
  s.outline();
  return s;
}

/** Iron-banded strongbox. 22x16 */
export function strongbox(open) {
  const s = new Sprite(22, 16);
  s.round(1, 4, 20, 11, 2, hex("#4a4f63"));
  s.rect(1, 12, 20, 3, hex("#2a3038"));
  if (open) s.round(1, 0, 20, 5, 2, hex("#2a3038")), s.rect(4, 4, 14, 2, hex("#7ffcff"));
  else s.round(1, 1, 20, 6, 2, hex("#6b6f82"));
  for (const x of [5, 15]) s.rect(x, 1, 2, 14, hex("#ffcf3a"));
  s.round(9, 6, 4, 5, 1, hex("#ffcf3a"));
  s.set(10, 8, hex("#1b1035"));
  s.outline();
  return s;
}

export function keyIcon() {
  const s = new Sprite(12, 7);
  s.round(0, 0, 6, 7, 2, hex("#ffcf3a"));
  s.rect(2, 2, 2, 3, hex("#1b1035"));
  s.rect(5, 3, 7, 2, hex("#ffcf3a"));
  s.rect(9, 5, 1, 2, hex("#ffcf3a"));
  s.rect(11, 5, 1, 2, hex("#ffcf3a"));
  s.outline();
  return s;
}

/** Notice board with a wanted poster of the captain. 26x30 */
export function noticeBoard() {
  const s = new Sprite(26, 30);
  s.rect(3, 12, 2, 17, hex("#5a3418"));
  s.rect(21, 12, 2, 17, hex("#5a3418"));
  s.round(0, 2, 26, 16, 2, hex("#a8642e"));
  s.rect(2, 4, 22, 12, hex("#8a5530"));
  s.rect(4, 5, 9, 10, hex("#fff1d6"));
  s.rect(6, 6, 5, 1, hex("#d8423f"));
  s.round(6, 8, 5, 4, 1, hex("#f6c89f"));
  s.rect(6, 8, 5, 1, hex("#d63a46"));
  s.rect(6, 13, 5, 1, hex("#5a3418"));
  s.rect(15, 6, 7, 6, hex("#fff1d6"));
  s.rect(16, 8, 5, 1, hex("#5a3418"));
  s.rect(16, 10, 3, 1, hex("#5a3418"));
  s.outline();
  return s;
}

/** Plank bridge deck, boards running across a north-south river (walked east to west). 16x16 */
export function bridgeDeck(vertical) {
  const s = new Sprite(16, 16);
  for (let i = 0; i < 16; i += 1) {
    const board = Math.floor(i / 4);
    const col = hex(board % 2 ? "#d99b58" : "#e7ab66");
    if (vertical) s.rect(0, i, 16, 1, col);
    else s.rect(i, 0, 1, 16, col);
    if (i % 4 === 3) vertical ? s.rect(0, i, 16, 1, hex("#a8642e")) : s.rect(i, 0, 1, 16, hex("#a8642e"));
  }
  if (vertical) s.rect(0, 0, 1, 16, hex("#5a3418")), s.rect(15, 0, 1, 16, hex("#5a3418"));
  else s.rect(0, 0, 16, 1, hex("#5a3418")), s.rect(0, 15, 16, 1, hex("#5a3418"));
  return s;
}

/** Rope rail post for bridge ends. 6x12 */
export function railPost() {
  const s = new Sprite(6, 12);
  s.rect(2, 2, 2, 10, hex("#5a3418"));
  s.rect(1, 1, 4, 2, hex("#8a5530"));
  s.outline();
  return s;
}

export const ENCOUNTER_OUTFITS = {
  lieutenant: { coat: "#f0ece0", coatDark: "#c8c0a8", pants: "#1c3358", skin: "#f0c8a0", hair: "#3a2418", sash: "#ffcf3a", hat: "tricorn", hatColor: "#1c3358", hatDark: "#ffcf3a", sword: true },
  hunter: { coat: "#3a2418", coatDark: "#2a1a10", pants: "#2a3038", skin: "#c8946a", hair: "#1b1035", sash: "#d8423f", hat: "hood", hatColor: "#2a1a10", hatDark: "#d8423f", musket: true },
};

export function encounterFrames() {
  const frames = {};
  for (const kind of Object.keys(MONSTER_LOOK)) {
    frames[`mon_${kind}_0`] = monster(kind, 0);
    frames[`mon_${kind}_1`] = monster(kind, 1);
    frames[`den_${kind}`] = den(kind, false);
    frames[`den_${kind}_broken`] = den(kind, true);
  }
  Object.assign(frames, {
    beacon_dark: beacon(false),
    beacon_lit: beacon(true),
    bell: bell(false),
    bell_rung: bell(true),
    altar: altar(false),
    altar_awake: altar(true),
    vent: vent(false),
    vent_hot: vent(true),
    wisp0: wisp(0),
    wisp1: wisp(1),
    cannon: cannon(false),
    cannon_spiked: cannon(true),
    strongbox: strongbox(false),
    strongbox_open: strongbox(true),
    key: keyIcon(),
    notice_board: noticeBoard(),
    bridge_v: bridgeDeck(false),
    bridge_h: bridgeDeck(true),
    rail_post: railPost(),
  });
  return frames;
}

export { OUTLINE };
