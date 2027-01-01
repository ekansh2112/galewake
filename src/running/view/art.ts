// Pictures made once at the start: ships as stacks of slices, clouds, and glows.
export const canvasOf = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!);
  return c;
};

export type ShipKind = "tanker" | "patrol" | "cargo" | "buyer";
/** Hull, dark hull, deck, trim. */
const PAINT: Record<ShipKind, readonly [string, string, string, string]> = {
  tanker: ["#7c2f2a", "#3b1a1d", "#8d9a8e", "#e9e4d2"],
  patrol: ["#8fa3a6", "#4b5c61", "#5f7378", "#f1f5f2"],
  cargo: ["#2f5f78", "#1b3644", "#7b8c86", "#d9dccd"],
  buyer: ["#3a3f4a", "#1f232b", "#6d6a5e", "#b7ae98"],
};
const SLICES = 13;

function slices(kind: ShipKind): HTMLCanvasElement[] {
  const w = 14;
  const h = kind === "tanker" ? 46 : 28;
  const [hull, dark, deck, trim] = PAINT[kind];
  return Array.from({ length: SLICES }, (_, i) =>
    canvasOf(w, h, (c) => {
      const box = (x: number, y: number, color: string, a = 1, b = 1): void => {
        c.fillStyle = color;
        c.fillRect(x, y, a, b);
      };
      for (let y = 0; y < h; y += 1) {
        const half = Math.min(6.2, 1 + y * 0.75) * (y > h - 3 ? 0.86 : 1);
        for (let x = 0; x < w; x += 1) {
          const dx = Math.abs(x + 0.5 - 7);
          if (i < 4 && dx < half * (0.82 + i * 0.06)) box(x, y, i < 2 ? dark : hull);
          if (i === 4 && dx < half) box(x, y, dx > half - 1.1 ? trim : deck);
        }
      }
      const stern = h - 11;
      if (kind === "tanker" || kind === "buyer") {
        if (i === 5) {
          box(6, 7, trim, 1, stern - 8);
          box(8, 7, dark, 1, stern - 8);
          for (let y = 10; y < stern - 2; y += 6) box(3, y, dark, 8, 1);
        }
        if (i > 4 && i < 11) box(2, stern, i % 2 ? trim : "#cfcab8", 10, 7);
        if (i === 9) box(2, stern, "#24343a", 10, 1);
        if (i > 9) box(6, stern + 7, hull, 3, 3);
        if (i === 12) box(6, stern + 7, "#111", 3, 3);
      }
      if (kind === "patrol") {
        if (i > 4 && i < 9) box(3, 11, i === 7 ? "#1d3138" : trim, 8, 8);
        if (i > 4 && i < 7) box(5, 5, dark, 4, 4);
        if (i === 6) box(6, 1, dark, 2, 5);
        if (i > 8) box(7, 14, dark);
        if (i === 12) box(5, 14, "#ff5a4d", 4, 1);
      }
      if (kind === "cargo" && i > 4 && i < 10) {
        for (let y = 7; y < h - 8; y += 4) for (const x of [2, 7]) box(x, y, ["#c8553d", "#e0b04a", "#4f8f7c", "#6b87a8"][(x + y) % 4]!, 5, 3);
        box(3, h - 7, trim, 8, 5);
      }
    }),
  );
}
export const SHIPS: Record<ShipKind, HTMLCanvasElement[]> = { tanker: slices("tanker"), patrol: slices("patrol"), cargo: slices("cargo"), buyer: slices("buyer") };

const glow = (color: string): HTMLCanvasElement =>
  canvasOf(128, 128, (c) => {
    const r = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, color);
    r.addColorStop(0.35, `${color}66`);
    r.addColorStop(1, `${color}00`);
    c.fillStyle = r;
    c.fillRect(0, 0, 128, 128);
  });
export const GLOW = { warm: glow("#ffd48a"), mint: glow("#a8ffd8"), red: glow("#ff5a4d") };

const puffs = (v: number): Array<[number, number, number]> => Array.from({ length: 11 }, (_, i) => [60 + ((i * 47 + v * 31) % 180), 62 + ((i * 29 + v * 17) % 62), 30 + ((i * 13 + v * 7) % 28)]);
const heap = (c: CanvasRenderingContext2D, v: number, lift: number, color: string): void => {
  c.fillStyle = color;
  for (const [x, y, r] of puffs(v)) {
    c.beginPath();
    c.arc(x, y + lift, r + (lift < 0 ? -9 : 0), 0, 7);
    c.fill();
  }
};
export const CLOUDS = [0, 1, 2].map((v) =>
  canvasOf(300, 190, (c) => {
    heap(c, v, 9, "#5f8f8a");
    heap(c, v, 0, "#a9cfc6");
    heap(c, v, -7, "#d7ece2");
  }),
);
export const CLOUD_SHADE = canvasOf(300, 190, (c) => heap(c, 0, 0, "#010c0b"));
