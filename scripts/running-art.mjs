// Draws every picture for Running Dark's sea: public-running/art/sea.png + sea.json (Phaser atlas).
// Ships are small voxel models, lit by the moon and drawn once for each of 48 headings.
// One art pixel is 3 world units. All original; run with: npm run art:running
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const OUT = path.resolve("public-running/art");
export const UNIT = 3;
const HEADINGS = 48;
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const INK = rgb("#020d11");
// Moonlight falls from the upper right.
const MOON = (() => { const v = [0.52, -0.5, 0.69]; const l = Math.hypot(...v); return v.map((n) => n / l); })();
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x, y) => BAYER[((y & 3) << 2) | (x & 3)];

const rand = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s, wrap = 0) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), m = (n) => (wrap ? ((n % wrap) + wrap) % wrap : n); const a = hash(m(xi), m(yi), s), b = hash(m(xi + 1), m(yi), s), c = hash(m(xi), m(yi + 1), s), d = hash(m(xi + 1), m(yi + 1), s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;

class Pic {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h * 4); }
  set(x, y, c, a = 255) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4; this.d[i] = clamp(c[0], 0, 255); this.d[i + 1] = clamp(c[1], 0, 255); this.d[i + 2] = clamp(c[2], 0, 255); this.d[i + 3] = a; }
  alpha(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
  rect(x, y, w, h, c, a) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
  outline(c, a = 255) { const on = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.alpha(x, y) && (this.alpha(x - 1, y) === 255 || this.alpha(x + 1, y) === 255 || this.alpha(x, y - 1) === 255 || this.alpha(x, y + 1) === 255)) on.push([x, y]); for (const [x, y] of on) this.set(x, y, c, a); return this; }
}
const sheet = {};
/** Night falls on everything except windows and lamps. */
function night(pic, k = 0.4) { const glow = new Set(["#ffdf9a", "#ff5a48", "#fff6d8"].map((h) => rgb(h).join())); for (let i = 0; i < pic.d.length; i += 4) { if (!pic.d[i + 3] || glow.has([pic.d[i], pic.d[i + 1], pic.d[i + 2]].join())) continue; const c = mix([pic.d[i], pic.d[i + 1], pic.d[i + 2]], [pic.d[i] * 0.3, pic.d[i + 1] * 0.45 + 12, pic.d[i + 2] * 0.55 + 26], k); pic.d[i] = c[0]; pic.d[i + 1] = c[1]; pic.d[i + 2] = c[2]; } return pic; }

// ---------- Ships ----------
const C = Object.fromEntries(Object.entries({ rust: "#8e3a2c", rustd: "#5f2422", black: "#1a242b", navy: "#24405f", rdeck: "#3a4a60", steel: "#7f9297", white: "#e4e6da", cream: "#e8dcbc", deck: "#8a5f48", decky: "#5b7270", pipe: "#d8b27a", red: "#c8402f", blue: "#2f6fa3", yellow: "#e3b04b", green: "#4c8c6b", glass: "#16262e", orange: "#de7b3a", wood: "#a8784a", grey: "#a9b4b2" }).map(([k, v]) => [k, rgb(v)]));
const LIT = { w: rgb("#ffdf9a"), r: rgb("#ff5a48"), g: rgb("#7dffb0"), b: rgb("#9fd8ff"), s: rgb("#fff6d8") };
const DEAD = { w: C.glass, r: rgb("#5a2422"), g: rgb("#1f4a38"), b: C.glass, s: C.steel };
/** half width of a hull y voxels from the bow */
const hull = (y, l, w, bow, stern = 0.82) => (y < bow ? w * Math.sin(((y + 0.9) / (bow + 0.9)) * Math.PI * 0.5) : y > l - 4 ? w * (stern + ((l - 1 - y) / 4) * (1 - stern)) : w);
const SHIPS = {
  tanker: { w: 13, l: 50, h: 19, at(x, y, z) { const d = Math.abs(x), hw = hull(y, 50, 6.3, 10);
    if (z < 5) return d < hw * (0.84 + z * 0.045) ? (z < 2 ? C.rust : z === 4 && y > 5 && y < 46 ? C.rustd : C.black) : 0;
    if (z === 5) return d < hw ? (d > hw - 1 ? C.rustd : y < 9 ? C.decky : C.deck) : 0;
    if (y >= 38 && y <= 45) { if (z <= 12 && d < 5.4) return (z === 8 || z === 11) && (y === 38 || d > 4.4) && (x + y) % 2 ? "w" : y === 38 && z === 12 ? "w" : C.cream; if (z === 13 && d < 6.4 && y < 42) return C.white; if (z === 14 && d < 3.4 && y < 41) return C.white; }
    if (y >= 43 && y <= 46 && d < 1.8 && z <= 17) return z >= 16 ? C.black : z >= 13 ? C.red : C.cream;
    if (z === 6) { if (d > hw - 1.1 && y > 3 && y % 3 === 0) return C.grey; if ((x === 0 || d === 2) && y > 9 && y < 36) return C.pipe; if (y > 10 && y < 36 && y % 8 === 2 && d < 5) return C.decky; }
    if (y === 22 && z <= 7 && d < 5.5) return C.pipe; if (y === 20 && d === 4 && z <= 11) return C.yellow; if (z === 11 && d <= 4 && y === 20) return C.yellow;
    if (y === 4 && x === 0 && z <= 11) return z === 11 ? "s" : C.grey; if (y === 48 && x === 0 && z <= 9) return z === 9 ? "w" : C.grey; return 0; } },
  patrol: { w: 9, l: 30, h: 17, at(x, y, z) { const d = Math.abs(x), hw = hull(y, 30, 4.4, 9);
    if (z < 4) return d < hw * (0.82 + z * 0.06) ? (z === 0 ? C.black : y > 7 && y < 11 ? (y < 9 ? C.red : C.blue) : C.grey) : 0; if (z === 4) return d < hw ? C.decky : 0;
    if (z <= 6 && y > 5 && y < 9 && d < 1.6) return C.steel; if (z === 6 && x === 0 && y > 2 && y < 6) return C.steel;
    if (y >= 11 && y <= 20 && z <= 8 && d < 3.5) return z === 7 && (y === 11 || d > 2.6) ? "b" : C.white; if (y >= 12 && y <= 16 && z <= 10 && d < 2.6) return z === 10 ? C.grey : z === 9 ? "b" : C.white;
    if (y === 17 && x === 0 && z <= 15) return z === 15 ? "r" : C.steel; if (y === 17 && d <= 2 && z === 13) return C.steel; if (y >= 21 && y < 24 && d < 2 && z <= 5) return C.orange; return 0; } },
  renn: { w: 11, l: 38, h: 21, at(x, y, z) { const d = Math.abs(x), hw = hull(y, 38, 5.4, 12);
    if (z < 5) return d < hw * (0.8 + z * 0.05) ? (z === 0 ? C.black : z === 3 ? C.red : C.navy) : 0; if (z === 5) return d < hw ? C.rdeck : 0;
    if (z <= 8 && y > 7 && y < 12 && d < 2.2) return C.grey; if (z === 7 && x === 0 && y > 2 && y < 8) return C.grey;
    if (y >= 14 && y <= 27 && z <= 9 && d < 4.4) return z === 8 && (y === 14 || d > 3.4) ? "b" : C.white; if (y >= 15 && y <= 21 && z <= 12 && d < 3.4) return z === 11 && (y === 15 || d > 2.4) ? "b" : z === 12 ? C.red : C.white;
    if (y === 22 && d <= 0 && z <= 19) return z === 19 ? "r" : C.steel; if (y === 22 && d <= 3 && (z === 15 || z === 17)) return C.steel; if (y > 23 && y < 27 && z <= 12 && d < 1.6) return z > 10 ? C.red : C.navy; return 0; } },
  trader: { w: 13, l: 44, h: 17, at(x, y, z) { const d = Math.abs(x), hw = hull(y, 44, 6.2, 9);
    if (z < 5) return d < hw * (0.84 + z * 0.045) ? (z < 2 ? C.rustd : C.blue) : 0; if (z === 5) return d < hw ? C.decky : 0;
    if (y >= 9 && y < 33 && z <= 10 && d < 5.4) { const bx = Math.floor((x + 6) / 4), by = Math.floor((y - 9) / 6), top = 7 + (hash(bx, by, 3) * 4 | 0); return z <= top && (y - 9) % 6 !== 5 && (x + 6) % 4 !== 3 ? [C.red, C.yellow, C.green, C.grey, C.orange, C.navy][(hash(bx, by, z > 8 ? 9 : 5) * 6) | 0] : 0; }
    if (y >= 35 && y <= 40 && z <= 12 && d < 5) return (z === 8 || z === 11) && (y === 35 || d > 4) && (x + y) % 2 ? "w" : C.white; if (y > 38 && y < 42 && z <= 15 && d < 1.6) return z > 13 ? C.black : C.orange; if (y === 3 && x === 0 && z <= 9) return z === 9 ? "s" : C.grey; return 0; } },
  buyer: { w: 15, l: 42, h: 15, at(x, y, z) { const d = Math.abs(x), hw = hull(y, 42, 6.9, 5, 0.94);
    if (z < 4) return d < hw * (0.88 + z * 0.04) ? (z < 1 ? C.rustd : C.black) : 0; if (z === 4) return d < hw ? C.decky : 0;
    for (const cy of [10, 19, 28]) { const r = Math.hypot(x, y - cy); if (r < 4.3 && z <= 7) return C.grey; if (r < 3 && z === 8) return C.steel; } if (y >= 34 && y <= 39 && z <= 10 && d < 4) return z === 8 && (y === 34 || d > 3) ? "w" : C.orange; if (x === 5 && y === 24 && z <= 12) return C.yellow; if (z === 12 && y === 24 && x >= 1 && x <= 5) return C.yellow; if (y === 3 && x === 0 && z <= 8) return z === 8 ? "g" : C.grey; return 0; } },
  boat: { w: 6, l: 16, h: 12, at(x, y, z) { const d = Math.abs(x + 0.5), hw = hull(y, 16, 2.9, 5); if (z < 3) return d < hw * (0.8 + z * 0.1) ? (z === 2 ? C.white : C.green) : 0; if (z === 3) return d < hw ? C.wood : 0; if (y > 8 && y < 13 && z < 7 && d < 2) return z === 5 && y === 9 ? "w" : z === 6 ? C.red : C.white; if (y === 6 && x === 0 && z < 10) return z === 9 ? "w" : C.wood; return 0; } },
};
const KY = 0.82, KZ = 0.95;
function shipPics(name, lights) {
  const M = SHIPS[name], cx = (M.w - 1) / 2, cy = (M.l - 1) / 2, size = Math.ceil(M.l * 1.04 + 8), tall = Math.ceil(M.l * KY + M.h * KZ + 10), oy = Math.round(tall - M.l * KY * 0.5 - 5);
  const vox = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= M.w || y >= M.l || z >= M.h ? 0 : M.at(Math.round(x - cx + (M.w % 2 ? 0 : 0.01)), y, z)), solid = new Map(); for (let z = 0; z < M.h; z++) for (let y = 0; y < M.l; y++) for (let x = 0; x < M.w; x++) { const c = vox(x, y, z); if (c) solid.set((z * M.l + y) * M.w + x, c); }
  const get = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= M.w || y >= M.l || z >= M.h ? 0 : solid.get((z * M.l + y) * M.w + x) || 0);
  for (let h = 0; h < HEADINGS; h++) {
    const a = (h / HEADINGS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), pic = new Pic(size, tall);
    for (let sy = 0; sy < tall; sy++) for (let sx = 0; sx < size; sx++) {
      for (let z = M.h - 1; z >= 0; z -= 0.34) {
        const rx = sx - size / 2 + 0.5, ry = (sy - oy + z * KZ) / KY, x = Math.round(rx * ca + ry * sa + cx), y = Math.round(-rx * sa + ry * ca + cy), zi = Math.round(z), c = get(x, y, zi); if (!c) continue;
        if (typeof c === "string") { pic.set(sx, sy, lights ? LIT[c] : DEAD[c]); break; }
        const e = (i, j, k) => (get(x + i, y + j, zi + k) ? 1 : 0), nx = e(-1, 0, 0) - e(1, 0, 0), ny = e(0, -1, 0) - e(0, 1, 0), nz = (e(0, 0, -1) || zi === 0 ? 1 : 0) - e(0, 0, 1); const wx = nx * ca - ny * sa, wy = nx * sa + ny * ca, len = Math.hypot(wx, wy, nz) || 1, top = !e(0, 0, 1);
        const light = Math.max(0, (wx * MOON[0] + wy * MOON[1] + nz * MOON[2]) / len), k = 0.34 + light * 0.72 + (top ? 0.08 : -0.06); const q = Math.round(k * 6 + (dither(sx, sy) - 0.5) * 0.5) / 6; pic.set(sx, sy, mix(c.map((v) => v * q), rgb("#0e4a58"), 0.16 * (1 - light))); break;
      }
    }
    sheet[`${name}${lights ? "" : "_dark"}_${h}`] = pic.outline(INK, 255);
  }
  return { ox: 0.5, oy: oy / tall };
}
const origins = {}; for (const n of Object.keys(SHIPS)) origins[n] = shipPics(n, true); shipPics("tanker", false); shipPics("buyer", false);

// ---------- Land ----------
const LAND = { sand: rgb("#a08a5e"), wet: rgb("#5f6a55"), grass: [rgb("#1c4636"), rgb("#2a5f42"), rgb("#3f7a4c"), rgb("#6a9a58")], rock: [rgb("#1d2c33"), rgb("#33464c"), rgb("#566b6c"), rgb("#8fa39a")] };
const pick = (ramp, v) => ramp[clamp(Math.floor(v * ramp.length), 0, ramp.length - 1)];
/** Draws a height field back to front, each column raised on a rock face. */
function terrain(w, h, lift, height, seed, pad = 26) {
  const pic = new Pic(w, h + pad); const H = (x, y) => Math.max(0, height(x, y));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = H(x, y); if (e <= 0) continue; const up = Math.round(Math.min(1, e * 2.6) * 5 + e * lift), dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), lit = clamp(0.5 - dx * lift * 0.13 + dy * lift * 0.13 + (fbm(x / 5, y / 5, seed + 5) - 0.5) * 0.35 + (dither(x, y) - 0.5) * 0.16, 0, 0.99), steep = Math.hypot(dx, dy) * lift; const top = e < 0.05 ? LAND.wet : e < 0.12 ? mix(LAND.sand, INK, 0.25 - lit * 0.3) : steep > 2.1 || e > 0.86 ? pick(LAND.rock, lit) : pick(LAND.grass, lit * 0.9);
    for (let k = 0; k <= up; k++) pic.set(x, y + pad - k, k === up ? top : mix(pick(LAND.rock, 0.1 + 0.5 * noise(x / 2, (y - k) / 3, seed)), INK, 0.25)); }
  return { pic, up: (x, y) => { const e = H(x, y); return Math.round(Math.min(1, e * 2.6) * 5 + e * lift); }, H, pad };
}
function pine(pic, x, y, s, v) { const a = [rgb("#0f2f2a"), rgb("#1b4a39"), rgb("#2f6b47"), rgb("#5c9460")]; for (let j = 0; j < s; j++) { const w = Math.round((j / s) * s * 0.42 + (j % 3 === 2 ? 0.9 : 0)); for (let i = -w; i <= w; i++) pic.set(x + i, y - s + j, a[clamp(Math.round(1 + i / Math.max(1, w) * 1.3 + (1 - j / s) * 0.9 + v), 0, 3)]); } pic.set(x, y, INK); }
function house(pic, x, y, w, h, roof, r) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pic.set(x + i, y - j, i > w * 0.6 ? rgb("#c9bd9c") : rgb("#7f7f74")); for (let j = 0; j < 3; j++) for (let i = -1 + j; i < w + 1 - j * 0.4; i++) pic.set(x + i, y - h - j, mix(rgb(roof), INK, i < w * 0.55 ? 0.35 : 0)); for (let j = 1; j < h - 1; j += 3) for (let i = 1; i < w - 1; i += 2) if (r() < 0.62) pic.set(x + i, y - j - 1, LIT.w); }
const forest = (T, r, n, ok, s0 = 6) => { const at = []; for (let i = 0; i < n; i++) { const x = Math.floor(r() * T.pic.w), y = Math.floor(r() * (T.pic.h - T.pad)), e = T.H(x, y); if (e > 0.16 && e < 0.9 && ok(x, y)) at.push([x, y, s0 + Math.floor(r() * 5), r() * 0.8 - 0.4]); } at.sort((a, b) => a[1] - b[1]).forEach(([x, y, s, v]) => pine(T.pic, x, y + T.pad - T.up(x, y), s, v)); };
const ISLES = [[74, 11, true], [88, 23, true], [82, 37, false], [66, 41, false], [40, 59, false]];
ISLES.forEach(([R, seed, lamp], n) => {
  const r = R / UNIT, w = Math.round(r * 2 + 14), h = Math.round(r * 2 * 0.9 + 12), cx = w / 2, cy = h / 2, rn = rand(seed), ridge = rn() * 3;
  const T = terrain(w, h, n === 4 ? 9 : 15, (x, y) => { const dx = (x - cx) / r, dy = (y - cy) / (r * 0.88), d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); const edge = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 5 + seed * 2), k = 1 - d / edge; return k <= 0 ? 0 : k * (0.55 + 0.75 * fbm(x / 9 + seed, y / 9, seed)) * (1 + 0.35 * Math.sin(dx * 2 + ridge)); }, seed);
  forest(T, rn, n === 4 ? 10 : 110, (x, y) => !(lamp && Math.hypot(x - cx, y - cy) < 6)); if (!lamp && n !== 4) for (let k = 0; k < 3; k++) { const x = Math.round(cx - 8 + k * 7), y = Math.round(cy + 7 + (k % 2) * 3); house(T.pic, x, y + T.pad - T.up(x, y), 5, 4, k % 2 ? "#a5483a" : "#7a5a86", rn); }
  const px = Math.round(cx), py = Math.round(cy) + T.pad - T.up(Math.round(cx), Math.round(cy));
  if (lamp) { for (let j = 0; j < 20; j++) { const q = j < 14 ? 2 - (j > 7 ? 0.6 : 0) : 2.6; for (let i = -3; i <= 3; i++) if (Math.abs(i) <= q) T.pic.set(px + i, py - j, j === 14 ? INK : j > 14 && j < 18 ? (Math.abs(i) < 2 ? LIT.s : C.black) : j >= 18 ? C.red : mix(Math.floor(j / 4) % 2 ? C.red : C.white, INK, i < 0 ? 0.42 : 0)); } }
  sheet[`isle_${n}`] = night(T.pic, 0.62).outline(INK, 190); origins[`isle_${n}`] = { ox: 0.5, oy: (cy + T.pad) / T.pic.h, lamp: lamp ? [0, py - 16 - (cy + T.pad)] : null };
  for (let f = 0; f < 3; f++) { const foam = new Pic(w + 12, h + 12); for (let y = 0; y < foam.h; y++) for (let x = 0; x < foam.w; x++) { const dx = (x - 6 - cx) / r, dy = (y - 6 - cy) / (r * 0.88), d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), edge = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 5 + seed * 2), out = (d / edge - 1) * r; if (out < -1 || out > 6) continue; const wob = noise(x / 3 + f * 5, y / 3, seed + f) * 2; if (Math.abs(out - 1 - wob) < 0.8) foam.set(x, y, rgb("#c9f3e4"), 235); else if (out < 5 - wob && dither(x, y) > out / 6) foam.set(x, y, rgb("#1e7a78"), 190); } sheet[`foam_${n}_${f}`] = foam; }
});
// The two coasts, each with its harbour town.
for (const side of ["a", "b"]) {
  const w = 190, h = 780, seed = side === "a" ? 71 : 97, rn = rand(seed), port = Math.round(((side === "a" ? 790 : 740) + 420) / UNIT), face = side === "a" ? 1 : -1;
  const shore = (y) => 176 - (Math.abs(y - port) < 52 ? 4 + Math.round(((y - port) / 52) ** 4 * 6) : 9) - 15 * fbm(y / 34, 3, seed) * Math.min(1, Math.abs(y - port) / 70), inland = (x, y) => shore(y) - (side === "a" ? x : w - 1 - x), town = (x, y) => Math.abs(y - port) < 62 && inland(x, y) < 78;
  const T = terrain(w, h, 20, (x, y) => { const k = inland(x, y); if (k <= 0) return 0; if (town(x, y)) return 0.13 + Math.max(0, (k - 40) / 260); return Math.min(0.8, (k / 62) * (0.4 + fbm(x / 20, y / 20, seed) * 1.1)); }, seed, 40);
  forest(T, rn, 2600, (x, y) => !town(x, y) || inland(x, y) > 62, 7);
  const lots = []; for (let i = 0; i < 130; i++) { const k = 7 + rn() * 62, y = Math.round(port - 56 + rn() * 112), x = Math.round(side === "a" ? shore(y) - k : w - 1 - shore(y) + k); if (lots.every((q) => Math.abs(q[0] - x) > 9 || Math.abs(q[1] - y) > 7)) lots.push([x, y, k]); }
  lots.sort((a, b) => a[1] - b[1]).forEach(([x, y, k]) => { const tall = k < 22 ? 4 + rn() * 3 : 5 + rn() * 9; house(T.pic, x - 4, y + 40 - T.up(x, y), 6 + Math.floor(rn() * 4), Math.round(tall), ["#8f4038", "#4d6470", "#7a5a46", "#39606a"][Math.floor(rn() * 4)], rn); });
  const X = (k) => (side === "a" ? Math.round(shore(port) + k) : Math.round(w - 1 - shore(port) - k)); for (const dy of [-15, 15]) for (let k = -4; k < 15; k++) for (let j = 0; j < 4; j++) T.pic.set(X(k), port + dy + 40 - 2 + j, j === 0 ? rgb("#b9986a") : j < 3 ? rgb("#7c6043") : INK); for (const dy of [-30, 2, 32]) { const x = X(-5), y = port + dy + 36; for (let j = 0; j < 20; j++) { T.pic.set(x, y - j, C.yellow); T.pic.set(x + 3 * face, y - j, mix(C.yellow, INK, 0.4)); } for (let i = -5; i < 15; i++) T.pic.set(x + i * face, y - 20, C.yellow); for (let j = 0; j < 7; j++) T.pic.set(x + 12 * face, y - 19 + j, C.steel); T.pic.set(x + 1, y - 21, LIT.r); }
  sheet[`coast_${side}`] = night(T.pic, 0.62); origins[`coast_${side}`] = { ox: 0, oy: 0, pad: 40 };
  for (let f = 0; f < 3; f++) { const foam = new Pic(24, h); for (let y = 0; y < h; y++) for (let x = 0; x < 24; x++) { const out = side === "a" ? x - 10 - (shore(y) - 166) : 23 - x - 10 - (shore(y) - 166), wob = noise(x / 3, y / 4 + f * 9, seed + f) * 2.4; if (out < -6) continue; if (Math.abs(out - 1 - wob) < 0.8) foam.set(x, y, rgb("#c9f3e4"), 235); else if (out < 7 - wob && dither(x, y) > out / 9) foam.set(x, y, rgb("#1e7a78"), 190); } sheet[`surf_${side}_${f}`] = foam; }
}

// ---------- Cloud: heaps of spheres, lit from the upper right ----------
const CLOUD = ["#1d3a47", "#2c515d", "#437078", "#659692", "#93beb0", "#cfe9d3"].map(rgb);
for (let n = 0; n < 6; n++) {
  const size = [1, 1.18, 1.36][n % 3], rx = (118 * size) / UNIT, ry = (66 * size) / UNIT, w = Math.ceil(rx * 2.5), h = Math.ceil(ry * 2.9), cx = w / 2, cy = h * 0.56, rn = rand(300 + n * 17), balls = [];
  for (let i = 0; i < 34; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()) * 0.86, x = Math.cos(a) * d * rx, y = Math.sin(a) * d * ry, edge = 1 - d * 0.55; balls.push([cx + x, cy + y * 0.8, (4 + rn() * 7 + 9 * edge) * size * 0.92, edge * 13 * size]); }
  const pic = new Pic(w, h), shade = new Pic(w, h);
  // Spheres melt into one soft surface; its slope gives the light.
  const top = new Float32Array(w * h).fill(-1); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let sum = 0; for (const [bx, by, r, lift] of balls) { const dx = x - bx, dy = (y - (by - lift * 0.45)) * 1.12, q = r * r - dx * dx - dy * dy; if (q > 0) sum += Math.exp((Math.sqrt(q) + lift * 0.7) * 0.42); } if (sum > 0) top[y * w + x] = Math.log(sum) / 0.42 + (fbm(x / 7, y / 7, n + 60) - 0.5) * 7; }
  const Z = (x, y, or) => { const v = x < 0 || y < 0 || x >= w || y >= h ? -1 : top[y * w + x]; return v < 0 ? or : v; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const z = top[y * w + x]; if (z < 0) continue; const nx = Z(x - 2, y, z - 3) - Z(x + 2, y, z - 3), ny = Z(x, y - 2, z - 3) - Z(x, y + 2, z - 3), len = Math.hypot(nx, ny, 4.4), l = (nx * MOON[0] + ny * MOON[1] + 4.4 * MOON[2]) / len, v = clamp(0.02 + l * 0.6 + (1 - y / h) * 0.34 + (dither(x, y) - 0.5) * 0.15, 0, 0.99); pic.set(x, y, pick(CLOUD, v)); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = ((x - cx) / rx) ** 2 + ((y - h * 0.5) / ry) ** 2 + (noise(x / 6, y / 6, n + 40) - 0.5) * 0.3; if (e < 1) shade.set(x, y, INK, e > 0.8 && dither(x, y) < (e - 0.8) * 5 ? 0 : 150); }
  sheet[`cloud_${n}`] = pic; sheet[`shade_${n}`] = shade;
}

// ---------- Water ----------
const SEA = ["#04171f", "#062029", "#082a34", "#0b3540"].map(rgb);
{ const s = 192, pic = new Pic(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = noise(x / 24, y / 12, 5, 8 * 1) * 0.6 + noise(x / 12, y / 6, 6, 16) * 0.4; const wrapY = noise((x % s) / 24, (y % s) / 12, 5, 8); pic.set(x, y, pick(SEA, clamp(v * 0.9 + (wrapY - 0.5) * 0.1 + (dither(x, y) - 0.5) * 0.2, 0, 0.99))); } sheet.sea = pic; }
for (let f = 0; f < 4; f++) { const s = 128, pic = new Pic(s, s), rn = rand(50), put = (x, y, c, a) => pic.set(((x % s) + s) % s, ((y % s) + s) % s, c, a); for (let i = 0; i < 90; i++) { const x = Math.floor(rn() * s), y = Math.floor(rn() * s), len = 2 + Math.floor(rn() * 6), phase = Math.floor(rn() * 4), b = (phase + f) % 4; if (b === 3) continue; const l = b === 1 ? len : Math.ceil(len * 0.5); for (let k = 0; k < l; k++) put(x + k - (l >> 1), y + (k === 0 || k === l - 1 ? 0 : -1), rgb(b === 1 ? "#1f6a74" : "#14505b"), 255); } sheet[`glint_${f}`] = pic; }
for (let f = 0; f < 3; f++) { const w = 96, h = 256, pic = new Pic(w, h), rn = rand(900 + f); for (let i = 0; i < 620; i++) { const y = Math.floor(rn() * h), g = (rn() + rn() + rn() + rn()) / 2 - 1, x = Math.round(w / 2 + g * w * 0.44), len = 1 + Math.floor(rn() * 5 * (1 - Math.abs(g))), c = Math.abs(g) < 0.22 && rn() < 0.55 ? "#e6fff0" : Math.abs(g) < 0.5 ? "#8fd6c8" : "#3f8f92"; for (let k = 0; k < len; k++) pic.set(x + k, y, rgb(c), 255); } sheet[`moon_${f}`] = pic; }

// ---------- Light, smoke, small things ----------
for (const [n, c, R] of [["warm", "#ffc46b", 26], ["red", "#ff4b3a", 26], ["mint", "#8dffd0", 30], ["cold", "#bfe8ff", 30], ["lamp", "#ffe2a8", 12]]) { const pic = new Pic(R * 2, R * 2); for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) { const d = Math.hypot(x - R + 0.5, y - R + 0.5) / R; if (d >= 1) continue; const v = (1 - d) ** 2.1; pic.set(x, y, rgb(c), Math.round(255 * Math.floor(v * 7 + dither(x, y)) / 8)); } sheet[`glow_${n}`] = pic; }
for (const [n, c] of [["look", "#ffe9b0"], ["hunt", "#ff5a46"], ["beam", "#fff1c4"]]) { const L = 100, half = n === "beam" ? 0.13 : 0.5, w = Math.ceil(Math.sin(half) * L * 2) + 4, pic = new Pic(w, L); for (let y = 0; y < L; y++) for (let x = 0; x < w; x++) { const dx = x - w / 2 + 0.5, dy = L - y, d = Math.hypot(dx, dy), a = Math.abs(Math.atan2(dx, dy)); if (a > half || d > L) continue; const v = (1 - d / L) * (n === "beam" ? 0.8 : 0.52) * (1 - (a / half) ** 4) + (n !== "beam" && a > half - 1.2 / d ? 0.28 : 0) + (n !== "beam" && d > L - 1.4 ? 0.3 : 0); pic.set(x, y, rgb(c), Math.round(255 * clamp(Math.floor(v * 8 + dither(x, y)) / 8, 0, 1))); } sheet[`cone_${n}`] = pic; }
for (let f = 0; f < 5; f++) { const pic = new Pic(11, 11), rn = rand(70 + f), R = 1.4 + f * 0.9; for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { const d = Math.hypot(x - 5, y - 5); if (d < R + rn() && dither(x, y) > f * 0.16) pic.set(x, y, rgb(f < 2 ? "#e9fff4" : "#8fd0c6"), 255); } sheet[`wake_${f}`] = pic; const puff = new Pic(13, 13); for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) { const d = Math.hypot(x - 6, y - 6); if (d < 1.6 + f) puff.set(x, y, mix(rgb("#5c6d72"), rgb("#a9bcb9"), clamp((x - y) / 12 + 0.5, 0, 1)), dither(x, y) > f * 0.19 ? 255 : 0); } sheet[`smoke_${f}`] = puff; }
for (const [n, c, l] of [["red", C.red, "r"], ["green", C.green, "g"]]) for (const on of [0, 1]) { const pic = new Pic(7, 11); for (let y = 4; y < 9; y++) for (let x = 1; x < 6; x++) if (Math.abs(x - 3) <= (y - 2) / 2.4) pic.set(x, y, mix(c, INK, x < 3 ? 0.45 : 0)); pic.set(3, 3, C.grey); pic.set(3, 2, on ? LIT[l] : DEAD[l]); for (let x = 1; x < 6; x++) pic.set(x, 9, rgb("#8fd6c8"), 200); sheet[`buoy_${n}_${on}`] = pic.outline(INK, 200); }
{ const pic = new Pic(64, 8); for (let x = 0; x < 64; x++) for (let y = 0; y < 8; y++) { const v = 1 - Math.abs(x - 31.5) / 32; pic.set(x, y, rgb("#c9ffe8"), Math.round(255 * 0.62 * v ** 2.2)); } sheet.band = pic; const px = new Pic(2, 2); px.rect(0, 0, 2, 2, [255, 255, 255]); sheet.px = px; const rain = new Pic(64, 64), rn = rand(8); for (let i = 0; i < 26; i++) { const x = rn() * 64, y = rn() * 64; for (let k = 0; k < 7; k++) rain.set((x - k * 0.35 + 64) % 64, (y + k) % 64, rgb("#a9d8dc"), 150); } sheet.rain = rain; }

// ---------- Pack ----------
const items = Object.entries(sheet).sort((a, b) => b[1].h - a[1].h || b[1].w - a[1].w), W = 2048, place = {}; let x = 0, y = 0, row = 0; for (const [n, p] of items) { if (x + p.w + 2 > W) { x = 0; y += row + 2; row = 0; } place[n] = [x, y]; x += p.w + 2; row = Math.max(row, p.h); } const H = y + row; const png = new PNG({ width: W, height: H }); for (const [n, p] of items) { const [ox, oy] = place[n]; for (let j = 0; j < p.h; j++) png.data.set(p.d.subarray(j * p.w * 4, (j + 1) * p.w * 4), ((oy + j) * W + ox) * 4); }
fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, "sea.png"), PNG.sync.write(png, { deflateLevel: 9 })); fs.writeFileSync(path.join(OUT, "sea.json"), JSON.stringify({ frames: Object.fromEntries(items.map(([n, p]) => [n, { frame: { x: place[n][0], y: place[n][1], w: p.w, h: p.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: p.w, h: p.h }, sourceSize: { w: p.w, h: p.h } }])), meta: { image: "sea.png", size: { w: W, h: H }, scale: "1" }, origins }));
console.log(`sea.png ${W}x${H}, ${items.length} frames, ${(fs.statSync(path.join(OUT, "sea.png")).size / 1024).toFixed(0)} KB`);
