// Small pixel-art toolkit shared by the atlas builders: a sprite buffer, colour helpers and a
// shelf packer that writes a PNG + Phaser JSON hash atlas.
import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

export const hex = (h, a = 255) => {
  const n = Number.parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};

/** Mix two #rrggbb colours; t = 0 gives a, 1 gives b. */
export function mix(a, b, t, alpha = 255) {
  const [ar, ag, ab] = hex(a);
  const [br, bg, bb] = hex(b);
  return [ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t].map((v) => Math.round(v)).concat(alpha);
}

export const OUTLINE = hex("#1b1035");

/** Stable pseudo-random 0..1 from integers, so generated art never changes between runs. */
export function noise(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export class Sprite {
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
  /** Rounded rectangle with pixel-stepped corners of radius r. */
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
  /** Filled ellipse centred on cx, cy. */
  oval(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
  }
  /** 1 px dark outline around every opaque pixel (4-neighbour), for the chunky sticker look. */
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

/** Shelf-pack named sprites into one atlas and write <name>.png and <name>.json to outDir. */
export function writeAtlas(outDir, name, frames, width = 256) {
  const PAD = 2;
  let cx = PAD;
  let cy = PAD;
  let rowH = 0;
  const placed = {};
  for (const [key, s] of Object.entries(frames)) {
    if (cx + s.w + PAD > width) {
      cx = PAD;
      cy += rowH + PAD;
      rowH = 0;
    }
    placed[key] = { x: cx, y: cy, s };
    cx += s.w + PAD;
    rowH = Math.max(rowH, s.h);
  }
  const height = 2 ** Math.ceil(Math.log2(cy + rowH + PAD));
  const png = new PNG({ width, height });
  png.data.fill(0);
  const json = { frames: {}, meta: { image: `${name}.png`, size: { w: width, h: height }, scale: "1" } };
  for (const [key, { x, y, s }] of Object.entries(placed)) {
    for (let j = 0; j < s.h; j += 1) {
      for (let i = 0; i < s.w; i += 1) {
        const c = s.get(i, j);
        if (!c) continue;
        const o = ((y + j) * width + (x + i)) * 4;
        png.data[o] = c[0];
        png.data[o + 1] = c[1];
        png.data[o + 2] = c[2];
        png.data[o + 3] = c[3];
      }
    }
    json.frames[key] = {
      frame: { x, y, w: s.w, h: s.h },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: s.w, h: s.h },
      sourceSize: { w: s.w, h: s.h },
    };
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${name}.png`), PNG.sync.write(png));
  fs.writeFileSync(path.join(outDir, `${name}.json`), `${JSON.stringify(json, null, 1)}\n`);
  console.log(`${name} atlas ${width}x${height}, ${Object.keys(frames).length} frames`);
}
