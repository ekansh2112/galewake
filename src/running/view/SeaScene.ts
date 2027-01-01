import Phaser from "phaser";
import { ISLES, PORT_A, PORT_B, RADAR, TICK, laneY, lerp, angleTo, type Pt } from "../core/sea.ts";
import { bandX, cloudX, coverAt, now, shipAt, sightOf, type Voyage } from "../core/voyage.ts";

/** World units per art pixel. */
const UNIT = 3;
const HEADINGS = 48;
const px = (v: number): number => v / UNIT;
/** Buyers lie this way, a little north of where you stop, so you end up alongside. */
const BERTH = { heading: 1.309, x: 4, y: -15 } as const;

export interface Look { rain: boolean; moon: number }
interface Origin { ox: number; oy: number; lamp?: [number, number] | null }
interface Pose extends Pt { a: number }

/**
 * The sea, drawn small (one art pixel is 3 world units) and scaled up by the browser, so a
 * cheap phone fills a quarter of the pixels or fewer. It only reads the voyage: every rule
 * lives in core/.
 */
export class SeaScene extends Phaser.Scene {
  private v!: Voyage;
  private look: Look = { rain: false, moon: 1 };
  private origins: Record<string, Origin> = {};
  private built: Phaser.GameObjects.GameObject[] = [];
  private water!: Phaser.GameObjects.TileSprite;
  private glint!: Phaser.GameObjects.TileSprite;
  private moonPath!: Phaser.GameObjects.Image;
  private foam: Array<{ img: Phaser.GameObjects.Image; key: string }> = [];
  private ship!: Phaser.GameObjects.Image;
  private ghostShip!: Phaser.GameObjects.Image;
  private ghostGlow!: Phaser.GameObjects.Image;
  private shipGlow!: Phaser.GameObjects.Image;
  private ping!: Phaser.GameObjects.Graphics;
  private lines!: Phaser.GameObjects.Graphics;
  private patrols: Array<{ hull: Phaser.GameObjects.Image; cone: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }> = [];
  private traders: Array<{ hull: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }> = [];
  private clouds: Array<{ top: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Image; see: number }> = [];
  private beams: Phaser.GameObjects.Image[] = [];
  private buoys: Phaser.GameObjects.Image[] = [];
  private band!: Phaser.GameObjects.Image;
  private bandLine!: Phaser.GameObjects.Image;
  private rain!: Phaser.GameObjects.TileSprite;
  private bits: Array<{ img: Phaser.GameObjects.Image; kind: "wake" | "smoke"; age: number; life: number; vx: number; vy: number }> = [];
  private spare: Phaser.GameObjects.Image[] = [];
  private cam = { x: 0, y: 0 };
  private from: { me: Pose; patrols: Pose[]; traders: Pose[]; ghost: Pose | null } | null = null;
  private hull = Math.PI / 2;
  private wakeIn = 0;
  private smokeIn = 0;
  /** Camera position in art pixels, for placing labels: see project(). */
  private view = { x: 0, y: 0, scale: 2 };

  constructor() {
    super("running-sea");
  }

  preload(): void {
    this.load.atlas("art", "art/sea.png", "art/sea.json");
    this.load.json("art-data", "art/sea.json");
  }

  create(): void {
    this.origins = (this.cache.json.get("art-data") as { origins: Record<string, Origin> }).origins;
    this.events.emit("ready");
  }

  private put(frame: string, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const img = this.add.image(Math.round(x), Math.round(y), "art", frame).setDepth(depth);
    this.built.push(img);
    return img;
  }
  private glow(kind: string, size = 1): Phaser.GameObjects.Image {
    return this.put(`glow_${kind}`, 0, 0, 40).setBlendMode(Phaser.BlendModes.ADD).setScale(size);
  }

  /** Builds the sea for a night. Call again for the next one. */
  show(v: Voyage, look: Look): void {
    for (const o of this.built) o.destroy();
    this.built = [];
    for (const b of this.bits) b.img.destroy();
    this.bits = [];
    this.spare = [];
    this.foam = [];
    this.v = v;
    this.look = look;
    this.from = null;
    const { width, height } = this.scale;
    const tile = (frame: string, depth: number): Phaser.GameObjects.TileSprite => {
      const t = this.add.tileSprite(0, 0, width, height, "art", frame).setOrigin(0).setScrollFactor(0).setDepth(depth);
      this.built.push(t);
      return t;
    };
    this.water = tile("sea", 0);
    this.glint = tile("glint_0", 1);
    this.moonPath = this.put("moon_0", 0, 0, 2).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5 * look.moon);
    this.rain = tile("rain", 70).setVisible(look.rain);

    for (const side of ["a", "b"] as const) {
      const x = side === "a" ? px(215) - 176 : px(2385) - 14;
      const land = this.put(`coast_${side}`, x, px(-420) - 40, 11).setOrigin(0);
      land.setDepth(11);
      const surf = this.put(`surf_${side}_0`, side === "a" ? x + 156 : x + 10, px(-420), 3).setOrigin(0);
      this.foam.push({ img: surf, key: `surf_${side}` });
      for (let i = 0; i < 5; i += 1) {
        const port = side === "a" ? PORT_A : PORT_B;
        this.glow("warm", 1.5).setPosition(px(port.x) + (side === "a" ? -1 : 1) * (18 + (i % 3) * 16), px(port.y) - 34 + i * 17).setDepth(12).setAlpha(0.22);
      }
    }
    this.beams = [];
    ISLES.forEach((isle, n) => {
      const o = this.origins[`isle_${n}`]!;
      const at = { x: px(isle.x), y: px(isle.y) };
      this.foam.push({ img: this.put(`foam_${n}_0`, at.x, at.y, 3), key: `foam_${n}` });
      this.put(`isle_${n}`, at.x, at.y, this.sortY(isle.y)).setOrigin(o.ox, o.oy);
      if (!o.lamp) return;
      const lamp = { x: at.x + o.lamp[0], y: at.y + o.lamp[1] };
      this.glow("lamp", 1.4).setPosition(lamp.x, lamp.y).setAlpha(0.95);
      this.beams.push(this.put("cone_beam", lamp.x, lamp.y, 39).setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5));
    });
    this.buoys = [];
    for (let x = 380; x <= 2240; x += 124) {
      for (const half of [-92, 92]) this.buoys.push(this.put(half < 0 ? "buoy_red_0" : "buoy_green_0", px(x), px(laneY(x) + half), 4).setOrigin(0.5, 0.8));
    }
    this.lines = this.add.graphics().setDepth(5);
    this.ping = this.add.graphics().setDepth(41);
    this.built.push(this.lines, this.ping);

    for (const s of v.night.stops) {
      const buyer = this.put("buyer_10", px(s.x), px(s.y), this.sortY(s.y - 45));
      buyer.setData("stop", s);
      this.origin(buyer, "buyer");
    }
    for (const f of v.fleets) {
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.257 + 0.4;
        const r = i === 5 ? 0 : 84;
        const at = { x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r * 0.86 };
        this.origin(this.put(`boat_${(i * 7) % HEADINGS}`, px(at.x), px(at.y), this.sortY(at.y)), "boat");
        this.glow("lamp", 0.8).setPosition(px(at.x), px(at.y) - 7).setAlpha(0.6);
      }
    }
    this.traders = v.traders.map(() => ({ hull: this.origin(this.put("trader_0", 0, 0, 10), "trader"), glow: this.glow("warm", 0.9).setAlpha(0.4) }));
    this.patrols = v.patrols.map((p) => ({
      hull: this.origin(this.put(p.renn ? "renn_0" : "patrol_0", 0, 0, 10), p.renn ? "renn" : "patrol"),
      cone: this.put("cone_look", 0, 0, 6).setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD),
      glow: this.glow("red", 1),
    }));
    this.ship = this.origin(this.put("tanker_0", 0, 0, 10), "tanker");
    this.shipGlow = this.glow("warm", 1.5);
    this.ghostShip = this.origin(this.put("tanker_0", 0, 0, 10), "tanker").setTintMode(Phaser.TintModes.FILL).setTint(0x8dffd0);
    this.ghostGlow = this.glow("mint", 1.3);
    this.clouds = v.clouds.map((c, i) => ({
      shade: this.put(`shade_${c.shape + (i % 2) * 3}`, 0, 0, 30).setAlpha(0.6),
      top: this.put(`cloud_${c.shape + (i % 2) * 3}`, 0, 0, 50),
      see: 0.95,
    }));
    if (look.rain) for (const c of this.clouds) c.top.setTint(0x8fa4ad);
    this.band = this.put("band", 0, 0, 60).setBlendMode(Phaser.BlendModes.ADD).setScale(1.2, 80);
    this.bandLine = this.put("px", 0, 0, 61).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5, 400);
    const me = shipAt(v);
    this.cam = { x: px(me.x), y: px(me.y) };
    this.hull = me.a;
  }

  private origin(img: Phaser.GameObjects.Image, kind: string): Phaser.GameObjects.Image {
    const o = this.origins[kind]!;
    return img.setOrigin(o.ox, o.oy);
  }
  private sortY(y: number): number {
    return 10 + y / 10_000;
  }

  /** Remember where everyone is, just before the rules move them on. */
  beforeTick(): void {
    const v = this.v;
    const me = shipAt(v);
    this.from = { me: { x: me.x, y: me.y, a: me.a }, patrols: v.patrols.map((p) => ({ x: p.x, y: p.y, a: p.a })), traders: v.traders.map((t) => ({ x: t.x, y: t.y, a: 0 })), ghost: v.ghost && { x: v.ghost.x, y: v.ghost.y, a: v.ghost.a } };
  }
  /** The camera in orbit takes its picture. */
  photo(): void {
    this.cameras.main.flash(420, 230, 255, 245);
  }

  /** part: how far we are between two ticks, 0 to 1. */
  draw(part: number, seconds: number, zoomedOut: boolean): void {
    const v = this.v;
    const t = this.time.now / 1000;
    const between = (a: Pose | undefined | null, b: Pose): Pose => (a && Math.abs(a.x - b.x) < 60 ? { x: lerp(a.x, b.x, part), y: lerp(a.y, b.y, part), a: a.a + angleTo(a.a, b.a) * part } : b);
    const me = { ...between(this.from?.me, shipAt(v)) };
    const clock = now(v) - (1 - part) * TICK;
    // Turn the hull at a ship's pace, and lie parallel to the buyer while loading.
    const loading = shipAt(v).stop !== undefined;
    const want = !loading ? me.a : Math.abs(angleTo(this.hull, BERTH.heading)) < Math.PI / 2 ? BERTH.heading : BERTH.heading + Math.PI;
    this.hull += Phaser.Math.Clamp(angleTo(this.hull, want), -seconds * 2.2, seconds * 2.2);
    me.a = this.hull;

    // The camera leads the ship a little. Whole art pixels here, the fraction in CSS: smooth and crisp.
    const ahead = zoomedOut ? 0 : 26;
    const ease = Math.min(1, seconds * 2.2);
    this.cam.x = lerp(this.cam.x, px(me.x) + Math.sin(me.a) * ahead, ease);
    this.cam.y = lerp(this.cam.y, px(me.y) - Math.cos(me.a) * ahead, ease);
    const { width, height } = this.scale;
    // Never look past the far edge of either coast.
    this.cam.x = Phaser.Math.Clamp(this.cam.x, px(215) - 176 + width / 2, px(2385) + 176 - width / 2);
    const left = this.cam.x - width / 2;
    const top = this.cam.y - height / 2;
    const sx = Math.floor(left);
    const sy = Math.floor(top);
    this.cameras.main.setScroll(sx, sy);
    const scale = Number(this.game.canvas.dataset["scale"] ?? 2);
    this.game.canvas.style.transform = `translate(${-(left - sx) * scale}px, ${-(top - sy) * scale}px)`;
    this.view = { x: left, y: top, scale };

    // Water
    this.water.setTilePosition(sx * 0.94 + t * 1.5, sy * 0.94);
    this.glint.setTilePosition(sx + Math.floor(t * 2), sy).setFrame(`glint_${Math.floor(t * 2.5) % 4}`);
    this.moonPath.setFrame(`moon_${Math.floor(t * 5) % 3}`).setPosition(Math.round(width * 0.72), Math.round(height / 2)).setScale(1, Math.max(1, height / 250));
    const beat = Math.floor(t * 2.2) % 3;
    for (const f of this.foam) f.img.setFrame(`${f.key}_${beat}`);
    this.buoys.forEach((b, i) => b.setFrame(`buoy_${i % 2 ? "green" : "red"}_${(t * 0.8 + (i >> 1) * 0.13) % 1 < 0.22 ? 1 : 0}`));
    this.beams.forEach((b, i) => b.setRotation(t * 0.55 + i * 2.4));

    // The planned line, port radar, and your signal
    const g = this.lines.clear();
    g.fillStyle(0xff9a7a, 0.85);
    for (let i = v.leg + 8; i < v.route.length; i += 9) {
      const s = v.route[i]!;
      if (s.stop === undefined) g.fillRect(Math.round(px(s.x)), Math.round(px(s.y)), 2, 2);
    }
    if (loading && v.loaded > 0) {
      // Hoses, with the cargo pulsing through them
      for (const dx of [-5, 3]) for (let i = 2; i < 13; i += 1) g.fillStyle((i + Math.floor(t * 9)) % 4 ? 0x0a1a20 : 0xffc46b, 1).fillRect(Math.round(px(me.x)) + dx, Math.round(px(me.y)) - i - 2, 2, 1);
    }
    for (const port of [PORT_A, PORT_B]) {
      g.fillStyle(0xffe2a8, 0.35);
      for (let i = 0; i < 120; i += 1) {
        const a = (i / 120) * Math.PI * 2;
        g.fillRect(Math.round(px(port.x + Math.cos(a) * RADAR)), Math.round(px(port.y + Math.sin(a) * RADAR)), 1, 1);
      }
      const a = t * 0.9;
      g.fillStyle(0xffe2a8, 0.09).slice(px(port.x), px(port.y), px(RADAR), a, a + 0.35).fillPath();
    }
    const ping = this.ping.clear();
    const beacon = v.ghost ? between(this.from?.ghost, v.ghost) : v.signal ? me : null;
    if (beacon) {
      const r = (t * 0.55) % 1;
      ping.lineStyle(1, 0x8dffd0, 0.9 * (1 - r)).strokeCircle(Math.round(px(beacon.x)), Math.round(px(beacon.y)) - 4, 8 + r * 34);
    }

    // Ships
    const face = (kind: string, a: number): string => `${kind}_${((Math.round((a / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS}`;
    const bob = (seed: number): number => Math.round(Math.sin(t * 1.3 + seed) * 0.6);
    const set = (img: Phaser.GameObjects.Image, kind: string, at: Pose, seed = 0): void => {
      img.setFrame(face(kind, at.a)).setPosition(Math.round(px(at.x)), Math.round(px(at.y)) + bob(seed)).setDepth(this.sortY(at.y));
    };
    const cover = coverAt(v, me, clock);
    set(this.ship, v.signal ? "tanker" : "tanker_dark", me);
    this.shipGlow.setPosition(px(me.x) - Math.sin(me.a) * 16, px(me.y) + Math.cos(me.a) * 13 - 9).setAlpha(v.signal ? 0.75 : 0);
    const ghost = v.ghost && between(this.from?.ghost, v.ghost);
    this.ghostShip.setVisible(!!ghost);
    this.ghostGlow.setVisible(!!ghost);
    if (ghost) {
      set(this.ghostShip, "tanker", ghost);
      this.ghostShip.setAlpha(0.35 + 0.25 * (Math.floor(t * 12) % 2));
      this.ghostGlow.setPosition(px(ghost.x), px(ghost.y) - 4).setAlpha(0.6);
    }
    v.traders.forEach((s, i) => {
      const at = between(this.from?.traders[i], { x: s.x, y: s.y, a: 0 });
      const view = this.traders[i]!;
      set(view.hull, "trader", { ...at, a: (s.dir * Math.PI) / 2 }, i);
      view.glow.setPosition(px(at.x) - s.dir * 13, px(at.y) - 9);
    });
    v.patrols.forEach((p, i) => {
      const at = between(this.from?.patrols[i], p);
      const view = this.patrols[i]!;
      const hunting = p.mode === "chase";
      set(view.hull, p.renn ? "renn" : "patrol", at, i + 5);
      const reach = px(sightOf(v, p, cover)) / 100;
      view.cone.setFrame(hunting ? "cone_hunt" : "cone_look").setPosition(Math.round(px(at.x)), Math.round(px(at.y)) - 4).setRotation(at.a + (p.mode === "patrol" ? Math.sin(t * 0.9 + i) * 0.05 : 0)).setScale(reach).setAlpha(p.busy ? 0.15 : 0.9);
      view.glow.setPosition(px(at.x), px(at.y) - 13).setAlpha(hunting ? (Math.floor(t * 7) % 2 ? 0.95 : 0.25) : 0.28);
    });
    for (const o of this.built) {
      if (!(o instanceof Phaser.GameObjects.Image)) continue;
      const s = o.getData("stop") as { x: number; y: number; vx?: number; vy?: number } | undefined;
      if (s) o.setPosition(Math.round(px(s.x + (s.vx ?? 0) * clock)) + BERTH.x, Math.round(px(s.y + (s.vy ?? 0) * clock)) + BERTH.y + bob(3));
    }

    // Clouds: high above their shadows, thin where you hide under one
    v.clouds.forEach((c, i) => {
      const view = this.clouds[i]!;
      const x = px(cloudX(c, clock));
      const y = px(c.y);
      const over = ((me.x - cloudX(c, clock)) / (150 * c.size)) ** 2 + ((me.y - c.y) / (100 * c.size)) ** 2 < 1;
      view.see = lerp(view.see, over ? 0.3 : 0.95, Math.min(1, seconds * 4));
      view.shade.setPosition(Math.round(x), Math.round(y));
      view.top.setPosition(Math.round(x + (x - this.cam.x) * 0.05), Math.round(y - 9 + (y - this.cam.y) * 0.05)).setAlpha(view.see);
    });

    // Satellite pass: a wall of cold light
    const band = bandX(v, clock);
    this.band.setVisible(band !== null);
    this.bandLine.setVisible(band !== null);
    if (band !== null) {
      this.band.setPosition(Math.round(px(band)), this.cam.y).setAlpha(0.75);
      this.bandLine.setPosition(Math.round(px(band)), this.cam.y).setAlpha(0.9);
    }
    if (this.look.rain) this.rain.setTilePosition(sx + t * 70, sy - t * 240);
    this.trail(me, seconds, shipAt(v).stop === undefined && v.leg < v.route.length - 1);
  }

  /** Foam behind the ship and smoke from the funnel, from a small pool. */
  private trail(me: Pose, seconds: number, moving: boolean): void {
    this.wakeIn -= seconds;
    this.smokeIn -= seconds;
    const spawn = (kind: "wake" | "smoke", x: number, y: number, vx: number, vy: number, life: number): void => {
      const img = this.spare.pop() ?? this.put("wake_0", 0, 0, 7);
      img.setVisible(true).setPosition(x, y).setDepth(kind === "wake" ? 7 : 45);
      this.bits.push({ img, kind, age: 0, life, vx, vy });
    };
    const back = { x: -Math.sin(me.a), y: Math.cos(me.a) * 0.82 };
    if (moving && this.wakeIn <= 0) {
      this.wakeIn = 0.07;
      for (const side of [-1, 1]) {
        const out = { x: Math.cos(me.a) * side, y: Math.sin(me.a) * side * 0.82 };
        spawn("wake", px(me.x) + back.x * 22 + out.x * 4, px(me.y) + back.y * 22 + out.y * 4, out.x * 3.4, out.y * 3.4, 2.4);
      }
    }
    if (moving && this.smokeIn <= 0) {
      this.smokeIn = 0.3;
      spawn("smoke", px(me.x) + back.x * 18, px(me.y) + back.y * 18 - 17, -2.5, -5, 2.6);
    }
    for (const b of this.bits) {
      b.age += seconds;
      b.img.x += b.vx * seconds;
      b.img.y += b.vy * seconds;
      b.img.setFrame(`${b.kind}_${Math.min(4, Math.floor((b.age / b.life) * 5))}`).setAlpha((b.kind === "smoke" ? 0.45 : 0.6) * (1 - b.age / b.life));
    }
    this.bits = this.bits.filter((b) => {
      if (b.age < b.life) return true;
      this.spare.push(b.img.setVisible(false));
      return false;
    });
  }

  /** Where a place at sea is on the page, in CSS pixels. */
  project(at: Pt): Pt {
    return { x: (px(at.x) - this.view.x) * this.view.scale, y: (px(at.y) - this.view.y) * this.view.scale };
  }
}
