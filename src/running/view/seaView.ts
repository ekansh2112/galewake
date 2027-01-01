// Draws the night. It only reads the voyage; every rule lives in core/.
import type { Order } from "../core/orders.ts";
import { LANE_HALF, TICK, WORLD, angleTo, clamp, dist, heading, isDry, lerp, tideOver, type Pt, type Sea, type SeaId } from "../core/sea.ts";
import { BERG_CORE, DRONE, LOAD_SECONDS, SIGHT, bandX, cloudX, coverAt, now, shipAt, sightOf, stopAt, type Voyage } from "../core/voyage.ts";
import { CLOUDS, CLOUD_SHADE, GLOW, SHIPS, type ShipKind } from "./art.ts";

interface Pose extends Pt { a: number }
/** Each sea keeps the same calm look in its own water. */
const WATER: Record<SeaId, { lit: string; dark: string; wave: string; waveDark: string; land: string; grass: string }> = {
  strait: { lit: "#073430", dark: "#04201e", wave: "#11504a", waveDark: "#0c3a35", land: "#2f5a44", grass: "#3d7355" },
  shallows: { lit: "#0c4038", dark: "#062823", wave: "#1a6054", waveDark: "#12463c", land: "#55613a", grass: "#6f7c48" },
  ice: { lit: "#0b3240", dark: "#061f2a", wave: "#1b5264", waveDark: "#123c4b", land: "#6f8791", grass: "#b9ccd2" },
  ring: { lit: "#0d2b36", dark: "#071a22", wave: "#1c4a59", waveDark: "#123440", land: "#37454a", grass: "#4b5d60" },
};
export interface SeaFrame {
  v: Voyage;
  /** How far we are between two ticks, 0 to 1. */
  part: number;
  seconds: number;
  scene: "title" | "sail";
  /** The order being considered while time is slowed. */
  order: Order | null;
  slow: boolean;
}

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FONT = '"Chakra Petch", sans-serif';
const copy = (p: Pose): Pose => ({ x: p.x, y: p.y, a: p.a });

export class SeaView {
  width = 0;
  height = 0;
  shake = 0;
  private density = 1;
  private zoom = 1;
  private baseZoom = 1;
  private time = 0;
  private flash = 0;
  private shipOn: Pt = { x: 0, y: 0 };
  private snapped = 0;
  private limit = 2;
  private cam: Pt = { x: 0, y: 0 };
  private sea!: Sea;
  private hull = Math.PI / 2;
  private foam: Array<Pt & { left: number; r: number }> = [];
  private cloudSee: number[] = [];
  private from: { me: Pose; patrols: Pose[]; traders: Pose[]; ghost: Pose | null } | null = null;
  readonly g: CanvasRenderingContext2D;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
    this.resize();
  }

  resize(): void {
    this.density = Math.min(2, devicePixelRatio || 1);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = this.width * this.density;
    this.canvas.height = this.height * this.density;
    this.baseZoom = clamp(Math.min(this.width / 560, this.height / 640), 0.62, 1.35);
    this.zoom = this.baseZoom;
    this.g.setTransform(this.density, 0, 0, this.density, 0, 0);
  }

  /** A new night: forget the last one. */
  reset(v: Voyage): void {
    const me = shipAt(v);
    this.cam = { x: me.x, y: me.y };
    this.hull = me.a;
    this.foam = [];
    this.cloudSee = [];
    this.from = null;
  }

  /** Remember where everyone is, just before the rules move them on. */
  beforeTick(v: Voyage): void {
    this.from = { me: copy(shipAt(v)), patrols: v.patrols.map(copy), traders: v.traders.map((t) => ({ x: t.x, y: t.y, a: 0 })), ghost: v.ghost && copy(v.ghost) };
  }

  /** Where your ship is on the page, with a little sea around it. */
  shipArea(): DOMRect {
    const box = this.canvas.getBoundingClientRect();
    return new DOMRect(box.left + this.shipOn.x - 85, box.top + this.shipOn.y - 75, 170, 150);
  }
  photo(count: number, limit: number): void {
    this.flash = 1;
    this.limit = limit;
    this.snapped = count;
  }

  draw(f: SeaFrame): void {
    const { v, part, seconds } = f;
    const g = this.g;
    this.time += seconds;
    this.flash = Math.max(0, this.flash - seconds * 1.8);
    this.shake = Math.max(0, this.shake - seconds * 2);
    const time = this.time;
    this.sea = v.sea;
    const tone = WATER[v.sea.id];
    const W = this.width;
    const H = this.height;
    const between = (a: Pose | null | undefined, b: Pose): Pose => (a && dist(a, b) < 60 ? { x: lerp(a.x, b.x, part), y: lerp(a.y, b.y, part), a: a.a + angleTo(a.a, b.a) * part } : copy(b));
    const clock = now(v) - (1 - part) * TICK;
    const at = shipAt(v);
    const me = between(this.from?.me, at);
    this.hull += clamp(angleTo(this.hull, me.a), -seconds * 2.4, seconds * 2.4);
    me.a = this.hull;
    const moving = at.stop === undefined && !at.quiet && v.leg < v.route.length - 1;
    const dark = !v.signal;
    const cover = coverAt(v, me, clock);

    this.zoom = lerp(this.zoom, this.baseZoom * (f.slow ? 0.74 : 1), 0.09);
    const z = this.zoom;
    const lead = moving && f.scene === "sail" && !f.slow ? v.speed * 1.1 : 0;
    this.cam.x = lerp(this.cam.x, me.x + Math.sin(me.a) * lead, 0.06);
    this.cam.y = lerp(this.cam.y, me.y - Math.cos(me.a) * lead, 0.06);
    // Leave room for the title card, or for the orders.
    const sx = W / 2 - (f.slow && W > H ? Math.min(W * 0.26, 225) : 0);
    const sy = H / 2 + (f.scene === "title" ? -H * 0.24 : f.slow && H > W ? -H * 0.2 : 0);
    const jolt = calm ? 0 : (Math.random() * 2 - 1) * this.shake * 8;

    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    g.fillStyle = dark ? tone.dark : tone.lit;
    g.fillRect(0, 0, W, H);
    g.save();
    g.translate(sx + jolt, sy);
    g.scale(z, z);
    g.translate(-this.cam.x, -this.cam.y);
    const left = this.cam.x - sx / z - 60;
    const right = this.cam.x + (W - sx) / z + 60;
    const top = this.cam.y - sy / z - 60;
    const bottom = this.cam.y + (H - sy) / z + 60;

    this.water(left, right, top, bottom, dark);
    this.markings(v, me);
    this.coast(-1);
    this.coast(1);
    this.ground(clock);
    v.sea.isles.forEach((isle, i) => this.isle(isle.x, isle.y, isle.r, i < 2));
    this.track(v, clock);

    if (moving && f.scene === "sail" && Math.random() < seconds * (f.slow ? 1 : 14)) this.foam.push({ x: me.x - Math.sin(me.a) * 50, y: me.y + Math.cos(me.a) * 50, left: 2, r: 4 });
    g.fillStyle = "#d8fff0";
    for (const b of this.foam) {
      b.left -= seconds;
      b.r += seconds * 9;
      g.globalAlpha = Math.max(0, b.left * 0.16);
      this.disc(b.x, b.y, b.r);
    }
    this.foam = this.foam.filter((b) => b.left > 0);
    g.globalAlpha = 1;

    if (f.scene === "sail") this.plan(v, me, f);
    for (const fleet of v.fleets) this.fleet(fleet);
    if (f.order) this.preview(f.order);

    v.patrols.forEach((p, i) => {
      const q = between(this.from?.patrols[i], p);
      if (p.drone) return this.droneSight(q, p.busy > 0);
      if (p.busy) return;
      const hot = p.mode === "chase";
      const r = sightOf(v, p, cover);
      const fade = g.createRadialGradient(q.x, q.y, 20, q.x, q.y, r);
      fade.addColorStop(0, hot ? "#ff5a4d88" : "#fff3c466");
      fade.addColorStop(1, hot ? "#ff5a4d10" : "#fff3c408");
      g.fillStyle = fade;
      g.beginPath();
      g.moveTo(q.x, q.y);
      g.arc(q.x, q.y, r, q.a - Math.PI / 2 - SIGHT.angle, q.a - Math.PI / 2 + SIGHT.angle);
      g.fill();
    });
    const buyers = v.night.stops.map((s, i) => ({ ...stopAt(s, clock), i, moving: s.vx ? heading({ x: 0, y: 0 }, { x: s.vx, y: s.vy ?? 0 }) : 1.1 }));
    const next = buyers[v.stopsDone];
    if (next) this.meeting(next, me, v.loaded);

    // Ships, far to near
    const ships: Array<{ y: number; draw: () => void }> = buyers.map((b) => ({ y: b.y, draw: () => this.ship("buyer", b.x, b.y, b.moving, 2.7) }));
    v.traders.forEach((t, i) => {
      const q = between(this.from?.traders[i], { x: t.x, y: t.y, a: 0 });
      ships.push({ y: q.y, draw: () => {
        this.ship("cargo", q.x, q.y, (t.dir * Math.PI) / 2, 2.5);
        this.lamp("warm", q.x, q.y - 20, 44, 0.5);
        this.tag(q.x, q.y, t.name, "#7fd8b9", false);
      } });
    });
    v.patrols.forEach((p, i) => {
      const q = between(this.from?.patrols[i], p);
      ships.push({ y: q.y, draw: () => {
        if (p.drone) return this.drone(q, p.busy > 0);
        const calmNow = p.mode === "patrol" || p.mode === "return";
        this.ship("patrol", q.x, q.y, q.a, 2.9);
        if (calmNow) this.lamp("warm", q.x, q.y - 20, 60, 0.6);
        else {
          this.lamp("red", q.x, q.y - 32, 90, Math.sin(time * 9) > 0 ? 0.9 : 0.3);
          this.words(p.mode === "chase" ? "!" : "?", q.x, q.y - 62, 30, p.mode === "chase" ? "#ff5a4d" : "#fff3c4");
        }
        if (p.renn) {
          this.lamp("red", q.x, q.y - 14, 70, 0.5);
          this.words("Renn", q.x, q.y + 58, 17, "#ffb3ab");
        }
      } });
    });
    ships.push({ y: me.y, draw: () => {
      this.ship("tanker", me.x, me.y, me.a, 2.9, cover ? 0.8 : 1);
      if (!v.signal) return;
      this.lamp("warm", me.x - Math.sin(me.a) * 48, me.y + Math.cos(me.a) * 48 - 26, 80, 0.9);
      this.lamp("mint", me.x, me.y - 14, 130, 0.35);
      if (f.scene === "sail") this.tag(me.x, me.y, "You", "#c9ffe4", true);
    } });
    if (v.ghost) {
      const q = between(this.from?.ghost, v.ghost);
      ships.push({ y: q.y, draw: () => {
        this.lamp("mint", q.x, q.y, 120, 0.5);
        this.ship("tanker", q.x, q.y, q.a, 2.9, 0.35 + 0.15 * Math.sin(time * 20), true);
        this.tag(q.x, q.y, "“You”", "#c9ffe4", true);
      } });
    }
    ships.sort((a, b) => a.y - b.y).forEach((s) => s.draw());

    const band = bandX(v, clock);
    if (band !== null) this.satellite(band, top, bottom);
    this.clouds(v, me, clock, left, right, seconds);
    if (cover && dark && f.scene === "sail") {
      g.strokeStyle = "#a8ffd8";
      g.lineWidth = 3;
      g.globalAlpha = 0.8;
      g.setLineDash([5, 8]);
      g.beginPath();
      g.arc(me.x, me.y - 10, 70, time, time + 6.28);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
    g.restore();

    if (dark && f.scene === "sail") {
      const shade = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.55);
      shade.addColorStop(0, "#010c0b00");
      shade.addColorStop(1, "#010c0bcc");
      g.fillStyle = shade;
      g.fillRect(0, 0, W, H);
    }
    this.shipOn = { x: sx + (me.x - this.cam.x) * z, y: sy + (me.y - this.cam.y) * z };
    if (this.snapped) this.polaroid(v, sx + (me.x - this.cam.x) * z, sy + (me.y - this.cam.y) * z);
    if (this.flash > 0) {
      g.globalAlpha = this.flash * 0.8;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (f.scene === "sail" && !f.slow) {
      const goal = next ? { x: next.x, y: next.y, name: v.night.stops[next.i]!.name } : { ...v.sea.to };
      this.pointer(goal, me, sx + (goal.x - this.cam.x) * z, sy + (goal.y - this.cam.y) * z);
      this.minimap(v, me, goal, clock);
    }
  }

  // ---------- Pieces ----------
  private disc(x: number, y: number, r: number): void {
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.fill();
  }
  private words(text: string, x: number, y: number, size: number, color: string): void {
    this.g.font = `700 ${size}px ${FONT}`;
    this.g.textAlign = "center";
    this.g.fillStyle = color;
    this.g.fillText(text, x, y);
  }
  private lamp(kind: keyof typeof GLOW, x: number, y: number, r: number, alpha: number): void {
    this.g.globalAlpha = alpha;
    this.g.drawImage(GLOW[kind], x - r, y - r, r * 2, r * 2);
    this.g.globalAlpha = 1;
  }
  private ship(kind: ShipKind, x: number, y: number, a: number, size: number, alpha = 1, wire = false): void {
    const g = this.g;
    const stack = SHIPS[kind];
    const w = stack[0]!.width * size;
    const h = stack[0]!.height * size;
    const bob = calm ? 0 : Math.sin(this.time * 1.6 + x * 0.01) * 1.5;
    g.save();
    g.globalAlpha = alpha * 0.4;
    g.translate(x + 9, y + 8);
    g.rotate(a);
    g.fillStyle = "#000";
    g.beginPath();
    g.ellipse(0, 0, w * 0.5, h * 0.52, 0, 0, 7);
    g.fill();
    g.restore();
    stack.forEach((slice, i) => {
      if (wire && i % 3) return;
      g.save();
      g.globalAlpha = alpha;
      g.translate(x, y - i * size * 1.05 + bob);
      g.rotate(a);
      g.drawImage(slice, -w / 2, -h / 2, w, h);
      g.restore();
    });
  }
  private tag(x: number, y: number, name: string, color: string, beacon: boolean): void {
    const g = this.g;
    g.strokeStyle = g.fillStyle = color;
    if (beacon) {
      const out = (this.time * 30) % 34;
      g.lineWidth = 2;
      g.globalAlpha = 1 - out / 34;
      g.beginPath();
      g.arc(x, y, 46 + out, 0, 7);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.moveTo(x, y - 62);
    g.lineTo(x - 7, y - 75);
    g.lineTo(x + 7, y - 75);
    g.fill();
    this.words(name, x, y - 82, 15 / Math.min(1, this.zoom + 0.12), color);
  }

  private water(left: number, right: number, top: number, bottom: number, dark: boolean): void {
    const g = this.g;
    const wave = dark ? WATER[this.sea.id].waveDark : WATER[this.sea.id].wave;
    for (let x = Math.floor(left / 64) * 64; x < right; x += 64) {
      for (let y = Math.floor(top / 40) * 40; y < bottom; y += 40) {
        const s = Math.sin(x * 12.9 + y * 78.2) * 43758.5;
        const r = s - Math.floor(s);
        g.fillStyle = wave;
        g.fillRect(x + r * 50 + Math.sin(this.time * 0.8 + r * 6) * 7, y + r * 30, 10 + r * 22, 2.5);
        if (r > 0.86) {
          g.fillStyle = "#8fd9c244";
          g.fillRect(x + r * 30, y + 12, 8 + 7 * Math.sin(this.time * 2 + r * 90), 2.5);
        }
      }
    }
  }

  private lanePath(offset: number, back = false): void {
    for (let i = 0; i <= 49; i += 1) {
      const x = 320 + (back ? 49 - i : i) * 40;
      this.g.lineTo(x, this.sea.lane(x) + offset);
    }
  }

  private markings(v: Voyage, me: Pt): void {
    const g = this.g;
    g.lineWidth = 3;
    g.strokeStyle = g.fillStyle = "#a8ffd8";
    g.globalAlpha = 0.75;
    g.setLineDash([4, 17]);
    for (const o of [-LANE_HALF, LANE_HALF]) {
      g.beginPath();
      this.lanePath(o);
      g.stroke();
    }
    g.setLineDash([]);
    g.globalAlpha = 0.05;
    g.beginPath();
    this.lanePath(-LANE_HALF);
    this.lanePath(LANE_HALF, true);
    g.fill();
    g.globalAlpha = 0.55;
    for (let x = 620; x < 2200; x += 520) this.words("SHIPPING LANE", x, this.sea.lane(x) + 7, 20, "#a8ffd8");
    // Closed water
    const edge = v.south ? 930 : 610;
    g.globalAlpha = 0.5;
    g.strokeStyle = "#ff5a4d";
    g.lineWidth = 2;
    g.setLineDash([26, 14]);
    g.beginPath();
    g.moveTo(330, edge);
    g.lineTo(2270, edge);
    g.stroke();
    g.setLineDash([]);
    for (let x = 560; x < 2200; x += 640) this.words("closed water", x, edge + (v.south ? 26 : -12), 20, "#ff5a4d");
    for (const port of [v.sea.from, v.sea.to]) {
      const hot = !v.signal && !v.ghost && dist(me, port) < v.sea.radar;
      g.strokeStyle = g.fillStyle = hot ? "#ff5a4d" : "#fff3c4";
      g.globalAlpha = hot ? 0.9 : 0.32;
      g.beginPath();
      g.arc(port.x, port.y, v.sea.radar, 0, 7);
      g.stroke();
      g.globalAlpha = hot ? 0.16 : 0.06;
      g.beginPath();
      g.moveTo(port.x, port.y);
      g.arc(port.x, port.y, v.sea.radar, this.time * 0.9, this.time * 0.9 + 0.5);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  private isle(x: number, y: number, r: number, lit: boolean): void {
    const g = this.g;
    for (let i = 16; i >= 0; i -= 2) {
      g.fillStyle = i > 12 ? "#2b6a61" : i > 0 ? "#1b2b27" : WATER[this.sea.id].land;
      const reach = r + (i > 12 ? 9 : 0);
      g.beginPath();
      for (let k = 0; k <= 14; k += 1) {
        const a = (k / 14) * 6.283;
        const q = reach * (1 + 0.13 * Math.sin(a * 3 + x) + 0.07 * Math.cos(a * 5 + y));
        g.lineTo(x + Math.cos(a) * q, y + i + Math.sin(a) * q * 0.82);
      }
      g.fill();
    }
    g.fillStyle = WATER[this.sea.id].grass;
    g.beginPath();
    g.ellipse(x - r * 0.2, y - r * 0.15, r * 0.55, r * 0.35, 0.3, 0, 7);
    g.fill();
    for (let k = 0; k < 7; k += 1) {
      const q = r * 0.6 * ((k % 3) / 3 + 0.3);
      const tx = x + Math.cos(k * 2.4) * q;
      const ty = y + Math.sin(k * 2.4) * q * 0.7;
      g.fillStyle = "#14382c";
      this.disc(tx, ty - 7, 9);
      g.fillStyle = "#4f8a63";
      this.disc(tx - 2, ty - 10, 6);
    }
    if (!lit) return;
    g.fillStyle = "#e6e0cc";
    g.fillRect(x - 5, y - 52, 10, 40);
    g.fillStyle = "#b5453b";
    g.fillRect(x - 5, y - 42, 10, 9);
    g.fillRect(x - 7, y - 58, 14, 7);
    this.lamp("warm", x, y - 54, 70, 0.8);
    g.save();
    g.translate(x, y - 54);
    g.rotate(this.time * 0.7 + x);
    g.fillStyle = "#ffe9b518";
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(330, -44);
    g.lineTo(330, 44);
    g.fill();
    g.restore();
  }

  private coast(side: -1 | 1): void {
    const g = this.g;
    const far = (side < 0 ? 0 : WORLD.w) + side * 900;
    const edge = (y: number): number => (side < 0 ? 205 : WORLD.w - 205) - side * 24 * Math.sin(y / 90) * (Math.abs(y - 770) < 130 ? 0.2 : 1);
    for (const [drop, color, out] of [[16, "#2b6a61", 9], [12, "#1b2b27", 0], [0, WATER[this.sea.id].land, 0]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(far, -400);
      for (let y = -400; y <= WORLD.h + 400; y += 40) g.lineTo(edge(y) - side * out, y + drop);
      g.lineTo(far, WORLD.h + 400);
      g.fill();
    }
    const port = side < 0 ? this.sea.from : this.sea.to;
    const pier = (side < 0 ? port.x - 62 : port.x) - 20;
    g.fillStyle = "#4a3a2b";
    g.fillRect(pier, port.y - 46, 100, 13);
    g.fillRect(pier, port.y + 40, 100, 13);
    for (let i = 0; i < 16; i += 1) {
      const x = (side < 0 ? 175 : WORLD.w - 175) + side * ((i * 53) % 150);
      const y = port.y - 200 + ((i * 97) % 400);
      const h = 18 + ((i * 7) % 22);
      g.fillStyle = "#10201e";
      g.fillRect(x - 13, y - h, 30, h + 4);
      g.fillStyle = "#c9c0a5";
      g.fillRect(x - 16, y - h, 20, h);
      g.fillStyle = "#8f4a3b";
      g.fillRect(x - 18, y - h - 7, 34, 9);
      g.fillStyle = "#ffdc8f";
      for (let j = 5; j < h - 5; j += 9) g.fillRect(x - 11, y - h + j, 5, 5);
      this.lamp("warm", x - 6, y - h / 2, 34, 0.35);
    }
  }

  private plan(v: Voyage, me: Pt, f: SeaFrame): void {
    const g = this.g;
    g.strokeStyle = "#ff8a7a";
    g.lineWidth = 3;
    g.globalAlpha = f.slow ? 0.4 : 0.75;
    g.setLineDash([14, 10]);
    g.beginPath();
    g.moveTo(me.x, me.y);
    for (let i = v.leg; i < v.route.length; i += 5) g.lineTo(v.route[i]!.x, v.route[i]!.y);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  private preview(order: Order): void {
    const g = this.g;
    const { boarded, satellites } = order.forecast;
    const from = order.forecast.trace.length;
    const end = Math.min(boarded ? from : Infinity, order.route.length - 1);
    g.strokeStyle = boarded ? "#ff5a4d" : "#c9ffe4";
    g.lineWidth = 6;
    g.beginPath();
    for (let i = 0; i <= end; i += 3) g.lineTo(order.route[i]!.x, order.route[i]!.y);
    g.stroke();
    if (boarded) {
      g.fillStyle = "#ff5a4d";
      this.disc(boarded.at.x, boarded.at.y, 16);
    }
    for (const s of satellites) {
      g.fillStyle = s.how === "open" ? "#ff5a4d" : "#c9ffe4";
      this.disc(s.at.x, s.at.y, 11);
    }
  }

  private fleet(f: Pt): void {
    const g = this.g;
    g.strokeStyle = "#a8ffd8";
    g.globalAlpha = 0.35;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(f.x, f.y, 100, 86, 0, 0, 7);
    g.stroke();
    g.globalAlpha = 1;
    for (let i = 0; i < 7; i += 1) {
      const a = i * 0.9 + 0.3;
      const x = f.x + Math.cos(a) * (40 + (i % 3) * 18);
      const y = f.y + Math.sin(a) * (34 + (i % 3) * 15);
      this.ship("buyer", x, y, a + Math.sin(this.time * 0.3 + i) * 0.3, 0.9);
      this.lamp("warm", x, y - 8, 30, 0.7);
    }
  }

  private meeting(b: Pt, me: Pt, loaded: number): void {
    const g = this.g;
    g.strokeStyle = "#a8ffd8";
    g.lineWidth = 3;
    g.globalAlpha = 0.8;
    g.beginPath();
    g.ellipse(b.x, b.y, 105, 88, 0, 0, 7);
    g.stroke();
    g.globalAlpha = 1;
    if (loaded <= 0) return;
    g.lineWidth = 9;
    g.beginPath();
    g.ellipse(b.x, b.y, 105, 88, 0, -1.57, -1.57 + 6.283 * clamp(loaded / LOAD_SECONDS, 0, 1));
    g.stroke();
    g.strokeStyle = "#111";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(b.x, b.y);
    g.quadraticCurveTo((b.x + me.x) / 2, (b.y + me.y) / 2 + 30, me.x, me.y);
    g.stroke();
  }

  private satellite(x: number, top: number, bottom: number): void {
    const g = this.g;
    const beam = g.createLinearGradient(x - 130, 0, x + 130, 0);
    beam.addColorStop(0, "#c9ffe400");
    beam.addColorStop(0.5, "#c9ffe466");
    beam.addColorStop(1, "#c9ffe400");
    g.fillStyle = beam;
    g.fillRect(x - 130, top, 260, bottom - top);
    g.fillStyle = "#fff";
    g.globalAlpha = 0.85;
    g.fillRect(x - 1.5, top, 3, bottom - top);
    g.globalAlpha = 0.35;
    for (let y = Math.floor(top / 36) * 36; y < bottom; y += 36) g.fillRect(x - 46, y, 92, 1.5);
    g.globalAlpha = 1;
  }

  /** Sandbanks and pack ice, which lie under everything that floats. */
  private ground(clock: number): void {
    const g = this.g;
    for (const i of this.sea.ice) {
      g.fillStyle = "#a9c6cf26";
      g.beginPath();
      g.ellipse(i.x, i.y, i.rx, i.ry, 0, 0, 7);
      g.fill();
      for (let n = 0; n < 46; n += 1) {
        const a = n * 2.399;
        const d = Math.sqrt((n + 0.5) / 46) * 0.94;
        const x = i.x + Math.cos(a) * d * i.rx;
        const y = i.y + Math.sin(a) * d * i.ry + Math.sin(this.time + n) * 1.2;
        const r = 9 + ((n * 7) % 11);
        g.fillStyle = "#6f97a6";
        this.floe(x, y + 4, r, n);
        g.fillStyle = "#cfe3e8";
        this.floe(x, y, r, n);
      }
    }
    for (const s of this.sea.shoals) {
      const water = clamp((tideOver(s, clock) + 1) / 2, 0, 1);
      const dry = isDry(s, clock);
      g.globalAlpha = dry ? 1 : 0.16 + 0.3 * (1 - water);
      g.fillStyle = "#d9f0d8";
      this.disc(s.x, s.y + 4, s.r + 7);
      g.fillStyle = dry ? "#b99a5b" : "#8f8a55";
      this.disc(s.x, s.y, s.r * (1 - water * 0.12));
      g.fillStyle = "#cdb277";
      if (dry) this.disc(s.x - s.r * 0.2, s.y - s.r * 0.18, s.r * 0.55);
      g.globalAlpha = 1;
      this.words(dry ? "sandbank" : "shallow", s.x, s.y + 6, 17, dry ? "#5b4413" : "#d9e8c066");
    }
  }
  private floe(x: number, y: number, r: number, n: number): void {
    this.g.beginPath();
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * 6.283 + n;
      const q = r * (0.75 + 0.25 * Math.sin(n * 3 + k * 2));
      this.g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.72);
    }
    this.g.fill();
  }
  /** The dark water you leave through ice. */
  private track(v: Voyage, clock: number): void {
    const g = this.g;
    g.fillStyle = WATER[this.sea.id].dark;
    for (const s of v.track) {
      g.globalAlpha = clamp((s.until - clock) / 6, 0, 1);
      this.disc(s.x, s.y, 20);
    }
    g.globalAlpha = 1;
  }
  private droneSight(q: Pt, resting: boolean): void {
    const g = this.g;
    g.globalAlpha = resting ? 0.25 : 1;
    const fade = g.createRadialGradient(q.x, q.y, 10, q.x, q.y, DRONE.range);
    fade.addColorStop(0, "#c79bff55");
    fade.addColorStop(1, "#c79bff12");
    g.fillStyle = fade;
    this.disc(q.x, q.y, DRONE.range);
    g.globalAlpha = 1;
  }
  private drone(q: Pt, resting: boolean): void {
    const g = this.g;
    g.fillStyle = "#0006";
    g.beginPath();
    g.ellipse(q.x, q.y + 6, 15, 7, 0, 0, 7);
    g.fill();
    const y = q.y - 46 + Math.sin(this.time * 3) * 2;
    g.fillStyle = "#d9d3e6";
    g.fillRect(q.x - 18, y - 2, 36, 4);
    g.fillStyle = "#8a7ca6";
    g.fillRect(q.x - 6, y - 6, 12, 12);
    g.fillStyle = "#f2ecff";
    for (const side of [-18, 18]) {
      g.beginPath();
      g.ellipse(q.x + side, y - 4, 9 * Math.abs(Math.cos(this.time * 24)) + 2, 2.5, 0, 0, 7);
      g.fill();
    }
    this.lamp("red", q.x, y + 4, 22, resting ? 0.3 : Math.sin(this.time * 7) > 0 ? 1 : 0.4);
  }

  private bergs(v: Voyage, clock: number, left: number, right: number): void {
    const g = this.g;
    const core = Math.sqrt(BERG_CORE);
    for (const c of v.clouds) {
      const x = cloudX(c, clock);
      if (x + 200 < left || x - 200 > right) continue;
      const rx = 118 * c.size;
      const ry = 66 * c.size;
      g.fillStyle = "#cfeaf21c";
      g.beginPath();
      g.ellipse(x, c.y, rx, ry, 0, 0, 7);
      g.fill();
      for (let i = 0; i <= 5; i += 1) {
        const up = i * 9;
        const s = core * (1 - i * 0.13);
        g.fillStyle = ["#7fa6b5", "#9fc3cf", "#bcd9e2", "#d4e9ee", "#e8f5f8", "#ffffff"][i]!;
        g.beginPath();
        for (let k = 0; k < 9; k += 1) {
          const a = (k / 9) * 6.283 + c.shape;
          const q = s * (1 + 0.16 * Math.sin(k * 2.3 + c.shape * 2));
          g.lineTo(x + Math.cos(a) * rx * q + i * 3, c.y + Math.sin(a) * ry * q - up);
        }
        g.fill();
      }
    }
  }

  /** Clouds float above their shadows, and thin out when you're under one. */
  private clouds(v: Voyage, me: Pt, clock: number, left: number, right: number, seconds: number): void {
    if (v.sea.bergs) return this.bergs(v, clock, left, right);
    const g = this.g;
    const shown = v.clouds.map((c, i) => ({ c, i, x: cloudX(c, clock), w: 300 * c.size, h: 190 * c.size })).filter((q) => q.x + q.w > left && q.x - q.w < right);
    g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.45;
    for (const q of shown) g.drawImage(CLOUD_SHADE, q.x - q.w / 2, q.c.y - q.h / 2, q.w, q.h);
    for (const q of shown) {
      const over = ((me.x - q.x) / (135 * q.c.size)) ** 2 + ((me.y - q.c.y) / (85 * q.c.size)) ** 2 < 1;
      const see = lerp(this.cloudSee[q.i] ?? 0.78, over ? 0.3 : 0.78, Math.min(1, seconds * 5));
      this.cloudSee[q.i] = see;
      g.globalAlpha = see;
      g.drawImage(CLOUDS[q.c.shape]!, q.x - q.w / 2 + (q.x - this.cam.x) * 0.06, q.c.y - q.h / 2 - 16, q.w, q.h);
    }
    g.imageSmoothingEnabled = false;
    g.globalAlpha = 1;
  }

  /** The satellite's picture of you, cut from the real screen. */
  private polaroid(v: Voyage, x: number, y: number): void {
    const frame = document.getElementById("photo")!;
    const d = this.density;
    frame.querySelector("canvas")!.getContext("2d")!.drawImage(this.canvas, (x - 90) * d, (y - 60) * d, 180 * d, 120 * d, 0, 0, 264, 176);
    const t = now(v);
    frame.querySelector("span")!.textContent = `Photo ${this.snapped} of ${this.limit}, 0${1 + Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    this.snapped = 0;
    frame.hidden = false;
    setTimeout(() => (frame.hidden = true), 3600);
  }

  /** An arrow at the edge of the screen when the next goal is out of sight. */
  private pointer(goal: Pt & { name: string }, me: Pt, x: number, y: number): void {
    const g = this.g;
    const W = this.width;
    const top = 172;
    const bottom = this.height - 190;
    if (x > 34 && x < W - 34 && y > top && y < bottom) return;
    const px = clamp(x, 34, W - 34);
    const py = clamp(y, Math.min(top, bottom), Math.max(top, bottom));
    g.save();
    g.translate(px, py);
    g.fillStyle = "#c9ffe4";
    this.disc(0, 0, 21);
    g.rotate(heading(me, goal) - Math.PI / 2);
    g.fillStyle = "#05221f";
    g.beginPath();
    g.moveTo(13, 0);
    g.lineTo(-7, -9);
    g.lineTo(-3, 0);
    g.lineTo(-7, 9);
    g.fill();
    g.restore();
    g.font = `700 15px ${FONT}`;
    g.textAlign = px > W / 2 ? "right" : "left";
    g.fillStyle = "#e6f7ee";
    g.fillText(goal.name, px + (px > W / 2 ? -27 : 27), py + 5);
  }

  private minimap(v: Voyage, me: Pt, goal: Pt, clock: number): void {
    const g = this.g;
    const w = Math.min(150, this.width * 0.33);
    const k = w / WORLD.w;
    const h = WORLD.h * k;
    g.save();
    g.translate(this.width - w - 10, 64);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.clip();
    g.fillStyle = "#05221fd9";
    g.fillRect(0, 0, w, h);
    g.lineWidth = 1;
    g.strokeStyle = "#a8ffd888";
    for (const o of [-LANE_HALF, LANE_HALF]) {
      g.beginPath();
      for (let x = 320; x < 2280; x += 80) g.lineTo(x * k, (v.sea.lane(x) + o) * k);
      g.stroke();
    }
    g.strokeStyle = "#fff3c466";
    for (const p of [v.sea.from, v.sea.to]) {
      g.beginPath();
      g.arc(p.x * k, p.y * k, v.sea.radar * k, 0, 7);
      g.stroke();
    }
    g.fillStyle = "#a9cfc677";
    for (const c of v.clouds) {
      g.beginPath();
      g.ellipse(cloudX(c, clock) * k, c.y * k, 110 * k, 60 * k, 0, 0, 7);
      g.fill();
    }
    const band = bandX(v, clock);
    if (band !== null) {
      g.fillStyle = "#fff";
      g.fillRect(band * k, 0, 2, h);
    }
    const dot = (p: Pt, color: string, r: number): void => {
      g.fillStyle = color;
      this.disc(p.x * k, p.y * k, r);
    };
    for (const p of v.patrols) if (!p.unknown) dot(p, p.drone ? "#c79bff" : "#ff5a4d", 3);
    dot(goal, "#ffd48a", 3.5);
    if (v.ghost) dot(v.ghost, "#c9ffe488", 3.5);
    dot(me, "#ffffff", 3.5);
    g.restore();
  }
}
