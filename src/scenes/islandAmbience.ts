import Phaser from "phaser";
import type { BiomeId } from "../core/types";
import type { IslandLayout, Rect } from "../core/islandLayout";
import { soundEngine, type AmbientId } from "../audio/soundEngine";
import { partyRibbon, partyText, PARTY_COLORS } from "../ui/partyKit";
import type { DayNight } from "../core/dayNight";
import { BLOB_KEY, GLOW_KEY, LIGHT_DEPTH, NightShade, ensureDepthArt } from "../ui/depth25";

/** The island art atlas (scripts/build-world-atlas.mjs). */
export const WORLD = "world";

/** Depth for a thing standing on footY: lower on screen draws in front. Stays under drops (34). */
export function depthAt(footY: number): number {
  return 20 + Math.max(0, footY) / 1000;
}

export function treeFrame(biome: BiomeId, step: 0 | 1): string {
  const kind =
    biome === "mire-mangrove" ? "mangrove" : biome === "glass-reef" ? "coral" : biome === "cinder-volcanic" ? "ashpalm" : "palm";
  return `${kind}${step}`;
}

interface Mood {
  /** A see-through wash over the world that sets the time of day and weather. */
  tint: number;
  tintAlpha: number;
  glow: number;
  glowAlpha: number;
  /** Particle frames and how they move, in screen space. */
  weather: { frames: string[]; perSec: number; vx: [number, number]; vy: [number, number]; life: number; tint?: number };
  critters: Array<"butterfly" | "gull" | "crab">;
  sounds: AmbientId[];
}

const MOODS: Record<BiomeId, Mood> = {
  "lantern-harbor": {
    tint: 0xff9a3a,
    tintAlpha: 0.07,
    glow: 0xffd27a,
    glowAlpha: 0.45,
    weather: { frames: ["leaf"], perSec: 3, vx: [40, 90], vy: [10, 40], life: 9000 },
    critters: ["butterfly", "butterfly", "gull", "gull", "crab"],
    sounds: ["gull", "bell"],
  },
  "cinder-volcanic": {
    tint: 0x7a1a08,
    tintAlpha: 0.16,
    glow: 0xff8a3a,
    glowAlpha: 0.55,
    weather: { frames: ["ash", "ash", "spray"], perSec: 7, vx: [-20, 20], vy: [-60, -25], life: 8000, tint: 0xffb070 },
    critters: ["crab"],
    sounds: ["crackle", "rumble"],
  },
  "bell-market": {
    tint: 0xffb060,
    tintAlpha: 0.06,
    glow: 0xffe08a,
    glowAlpha: 0.4,
    weather: { frames: ["petal"], perSec: 4, vx: [30, 70], vy: [20, 50], life: 9000 },
    critters: ["butterfly", "butterfly", "butterfly", "gull"],
    sounds: ["bell", "gull"],
  },
  "glass-reef": {
    tint: 0x1a6a9a,
    tintAlpha: 0.1,
    glow: 0x8ef0ff,
    glowAlpha: 0.5,
    weather: { frames: ["spray"], perSec: 5, vx: [-15, 15], vy: [-45, -20], life: 7000, tint: 0xbff6ff },
    critters: ["crab", "crab", "gull"],
    sounds: ["chime", "gull"],
  },
  "mire-mangrove": {
    tint: 0x08201a,
    tintAlpha: 0.3,
    glow: 0xd8ff8a,
    glowAlpha: 0.6,
    weather: { frames: ["firefly"], perSec: 3, vx: [-18, 18], vy: [-18, 12], life: 6000, tint: 0xe8ff9a },
    critters: ["butterfly"],
    sounds: ["frog", "frog"],
  },
  "iron-citadel": {
    tint: 0x101830,
    tintAlpha: 0.24,
    glow: 0xffc070,
    glowAlpha: 0.5,
    weather: { frames: ["rain"], perSec: 26, vx: [-70, -50], vy: [520, 620], life: 1500, tint: 0xcfe0ff },
    critters: ["gull"],
    sounds: ["clank", "rumble"],
  },
};

/** Art that glows after dark-ish moods, with the glow's radius (game px) and offset. */
const LIGHTS: Record<string, { r: number; dy: number }> = {
  lantern: { r: 70, dy: -78 },
  swamp_lantern: { r: 80, dy: -84 },
  lighthouse: { r: 110, dy: -170 },
  sigil_lit: { r: 70, dy: 0 },
  lava0: { r: 60, dy: 0 },
  shrine: { r: 70, dy: -50 },
};

const MAX_PARTICLES = 40;
const SHORE_X = 200;

type Zone = "town" | "wilds" | "camp" | "fort";

interface Critter {
  kind: "butterfly" | "gull" | "crab";
  sprite: Phaser.GameObjects.Image;
  /** A gull's shadow on the ground, well below it: it reads as flying high. */
  shadow?: Phaser.GameObjects.Image | undefined;
  vx: number;
  vy: number;
  t: number;
  home: { x: number; y: number };
}

/**
 * Everything on an island that makes it feel alive but never touches play: colour mood, lights,
 * weather, critters, smoke, swaying trees, see-through fronts, cloud shadows, zone banners, small
 * decor and ambient sound. Nothing here adds a collider or reads input.
 */
export class IslandAmbience {
  private mood: Mood;
  private glows: Array<{ img: Phaser.GameObjects.Image; base: number; phase: number }> = [];
  private swayers: Phaser.GameObjects.Image[] = [];
  private critters: Critter[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  private chimneys: Array<{ x: number; y: number }> = [];
  private weather?: Phaser.GameObjects.Particles.ParticleEmitter;
  private zone: Zone | null = null;
  private banner: Array<Phaser.GameObjects.Image | Phaser.GameObjects.Text> = [];
  private swayStep = 0;
  private timers = { sway: 0, smoke: 0, wave: 1200, sound: 4000, perf: 0 };
  private slowFrames = 0;
  private reduced = false;
  private shade!: NightShade;
  /** Lit windows, the captain's lantern and fireflies: they only show after dark. */
  private nightLights: Array<{ img: Phaser.GameObjects.Image; base: number; phase: number }> = [];
  private lantern!: Phaser.GameObjects.Image;
  private fireflies: Array<{ img: Phaser.GameObjects.Image; x: number; y: number; phase: number }> = [];
  /** Prop shadows swing round with the sun and stretch at dawn and dusk. */
  private shadows: Array<{ img: Phaser.GameObjects.Image; x: number; sx: number }> = [];
  private night: DayNight | null = null;
  /** The lighthouse's sweeping beam after dark. */
  private beam: { tri: Phaser.GameObjects.Triangle; x: number; y: number } | null = null;

  constructor(
    private scene: Phaser.Scene,
    private layout: IslandLayout,
    private biome: BiomeId,
    private tall: Phaser.GameObjects.Image[],
  ) {
    this.mood = MOODS[biome];
    this.makeSoftTextures();
    ensureDepthArt(scene);
    this.addDecor();
    this.collectArt();
    this.addMood();
    this.addWeather();
    this.addCritters();
    this.addClouds();
    this.addNight();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.weather?.destroy();
      for (const part of this.banner) part.destroy();
    });
  }

  /** NPCs breathe: a small squash now and then so the town never stands frozen. */
  addIdler(sprite: Phaser.GameObjects.Image): void {
    const base = sprite.scaleY;
    this.scene.tweens.add({
      targets: sprite,
      scaleY: base * 0.94,
      duration: 260,
      yoyo: true,
      repeat: -1,
      repeatDelay: Phaser.Math.Between(1800, 3600),
      delay: Phaser.Math.Between(0, 2000),
      ease: "Sine.easeInOut",
    });
  }

  update(dt: number, px: number, footY: number, dn: DayNight): void {
    this.night = dn;
    this.updateNight(dn, px, footY);
    this.watchFrameRate(dt);
    this.updateSway(dt);
    this.updateSmoke(dt);
    this.updateGlows();
    this.updateCritters(dt, px, footY);
    this.updateFronts(px, footY);
    this.updateClouds(dt);
    this.updateZone(px, footY);
    this.updateSound(dt, px);
  }

  // ------------------------------------------------------------------ setup

  private makeSoftTextures(): void {
    const tex = this.scene.textures;
    if (!tex.exists("soft_light")) {
      const c = tex.createCanvas("soft_light", 64, 64);
      const ctx = c?.getContext();
      if (c && ctx) {
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.4, "rgba(255,255,255,0.45)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        c.refresh();
      }
    }
    if (!tex.exists("cloud_shadow")) {
      const c = tex.createCanvas("cloud_shadow", 128, 64);
      const ctx = c?.getContext();
      if (c && ctx) {
        for (const [x, y, r] of [
          [40, 34, 26],
          [70, 28, 30],
          [96, 36, 22],
        ] as const) {
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "rgba(16,12,40,0.9)");
          g.addColorStop(1, "rgba(16,12,40,0)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 128, 64);
        }
        c.refresh();
      }
    }
  }

  /** Small cosmetic decor: flower beds by doors, tide pools on the beach, rocks, signposts. */
  private addDecor(): void {
    const { scene, layout } = this;
    const solid = (x: number, y: number) =>
      layout.colliders.some((r) => x > r.x - 24 && x < r.x + r.w + 24 && y > r.y - 24 && y < r.y + r.h + 24) ||
      layout.paths.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    const put = (frame: string, x: number, y: number, flat = true) => {
      if (solid(x, y)) return;
      scene.add
        .image(x, y, WORLD, frame)
        .setOrigin(0.5, 1)
        .setScale(3)
        .setDepth(flat ? 4 : depthAt(y));
    };
    if (this.biome !== "cinder-volcanic" && this.biome !== "iron-citadel") {
      for (const h of layout.houses) put("flower_bed", h.x + 50, h.y + 214);
    }
    for (let y = 160; y < layout.mapHeight - 120; y += 520) put("tide_pool", 216, y + ((y * 7) % 90));
    const rand = new Phaser.Math.RandomDataGenerator([layout.islandId]);
    for (let i = 0; i < 18; i += 1) {
      put("rock", rand.between(320, layout.mapWidth - 120), rand.between(120, layout.mapHeight - 80), false);
    }
    const road = layout.paths[0];
    if (road) put("signpost", road.x + 140, road.y - 8, false);
  }

  /** Find lights, chimneys and swaying trees among the art the scene already placed. */
  private collectArt(): void {
    for (const obj of this.scene.children.list) {
      if (!(obj instanceof Phaser.GameObjects.Image) || obj.texture.key !== WORLD) continue;
      const name = obj.frame.name;
      if (obj.getData("sway")) this.swayers.push(obj);
      if (name === "house_red" || name === "house_blue") {
        this.chimneys.push({ x: obj.x + 54, y: obj.y - 176 });
        // Two windows either side of the door light up at night.
        for (const dx of [-54, 54]) this.addNightLight(obj.x + dx, obj.y - 84, 1.3, 0xffb84a);
      }
      if (name.startsWith("shadow_")) this.shadows.push({ img: obj, x: obj.x, sx: obj.scaleX });
      if (name === "lighthouse" && !this.beam) {
        const tri = this.scene.add
          .triangle(0, 0, 0, 0, 900, -110, 900, 110, 0xfff2b0, 1)
          .setOrigin(0, 0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0)
          .setDepth(LIGHT_DEPTH);
        this.beam = { tri, x: obj.x, y: obj.y - obj.displayHeight + 22 };
      }
      const light = LIGHTS[name];
      if (light) this.addGlow(obj.x, obj.y + light.dy, light.r);
    }
  }

  private addGlow(x: number, y: number, r: number): void {
    const base = this.mood.glowAlpha;
    const img = this.scene.add
      .image(x, y, "soft_light")
      .setDisplaySize(r * 2, r * 2)
      .setTint(this.mood.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(base)
      .setDepth(LIGHT_DEPTH);
    this.glows.push({ img, base, phase: (x * 0.013 + y * 0.007) % (Math.PI * 2) });
  }

  private addMood(): void {
    this.scene.add
      .rectangle(640, 360, 1280, 720, this.mood.tint, this.mood.tintAlpha)
      .setScrollFactor(0)
      .setDepth(900);
  }

  private addWeather(): void {
    const w = this.mood.weather;
    const fromTop = w.vy[0] > 0;
    this.weather = this.scene.add.particles(0, 0, WORLD, {
      frame: w.frames,
      x: { min: -80, max: 1360 },
      y: fromTop ? { min: -40, max: 0 } : { min: 0, max: 760 },
      speedX: { min: w.vx[0], max: w.vx[1] },
      speedY: { min: w.vy[0], max: w.vy[1] },
      lifespan: w.life,
      scale: 3,
      alpha: fromTop ? { start: 0.85, end: 0.6 } : { start: 0, end: 0, ease: (t: number) => Math.sin(t * Math.PI) * 0.9 },
      rotate: { min: -40, max: 40 },
      frequency: 1000 / w.perSec,
      maxAliveParticles: MAX_PARTICLES,
      ...(w.tint !== undefined ? { tint: w.tint } : {}),
    });
    this.weather.setScrollFactor(0).setDepth(902);
  }

  private addCritters(): void {
    const { scene, layout } = this;
    const rand = new Phaser.Math.RandomDataGenerator([`${layout.islandId}-critters`]);
    for (const kind of this.mood.critters) {
      let home: { x: number; y: number };
      if (kind === "crab") home = { x: 228, y: rand.between(200, layout.mapHeight - 200) };
      else if (kind === "gull") home = { x: rand.between(-200, 400), y: rand.between(100, layout.mapHeight - 100) };
      else {
        const t = layout.trees[rand.between(0, Math.max(0, layout.trees.length - 1))] ?? layout.npc;
        home = { x: t.x, y: t.y - 40 };
      }
      const frame = kind === "butterfly" ? `butterfly${rand.between(0, 2) * 2}` : `${kind}0`;
      const sprite = scene.add.image(home.x, home.y, WORLD, frame).setScale(3).setDepth(kind === "gull" ? 70 : depthAt(home.y));
      const shadow = kind === "gull" ? scene.add.image(home.x, home.y, BLOB_KEY).setScale(0.55, 0.35).setAlpha(0.2).setDepth(5) : undefined;
      this.critters.push({ kind, sprite, shadow, vx: kind === "gull" ? 90 : 0, vy: 0, t: rand.frac() * 1000, home });
    }
  }

  private addClouds(): void {
    if (this.biome === "mire-mangrove") return;
    const rand = new Phaser.Math.RandomDataGenerator([`${this.layout.islandId}-clouds`]);
    for (let i = 0; i < 3; i += 1) {
      this.clouds.push(
        this.scene.add
          .image(rand.between(0, this.layout.mapWidth), rand.between(0, this.layout.mapHeight), "cloud_shadow")
          .setScale(6)
          .setAlpha(this.biome === "iron-citadel" ? 0.22 : 0.14)
          .setDepth(6),
      );
    }
  }

  // ----------------------------------------------------------------- update

  /** If the phone can't keep up, thin the weather and stop the extras rather than drop frames. */
  private watchFrameRate(dt: number): void {
    if (this.reduced) return;
    this.timers.perf += dt;
    if (dt > 24) this.slowFrames += 1;
    if (this.timers.perf < 2000) return;
    if (this.slowFrames > 40) {
      this.reduced = true;
      this.weather?.setFrequency((1000 / this.mood.weather.perSec) * 3);
      for (const c of this.clouds) c.setVisible(false);
    }
    this.timers.perf = 0;
    this.slowFrames = 0;
  }

  private updateSway(dt: number): void {
    this.timers.sway += dt;
    if (this.timers.sway < 650) return;
    this.timers.sway = 0;
    this.swayStep += 1;
    this.swayers.forEach((tree, i) => {
      if ((i + this.swayStep) % 3 !== 0) return;
      const alt = tree.getData("sway") as string;
      const now = tree.frame.name;
      tree.setFrame(alt).setData("sway", now);
    });
  }

  private updateSmoke(dt: number): void {
    if (this.reduced || this.chimneys.length === 0) return;
    this.timers.smoke += dt;
    if (this.timers.smoke < 700) return;
    this.timers.smoke = 0;
    const cam = this.scene.cameras.main.worldView;
    for (const c of this.chimneys) {
      if (!cam.contains(c.x, c.y + 100)) continue;
      const puff = this.scene.add.image(c.x, c.y, WORLD, Math.random() < 0.5 ? "puff_s" : "puff_m").setScale(3).setAlpha(0.7).setDepth(59);
      this.scene.tweens.add({
        targets: puff,
        y: c.y - 70,
        x: c.x + 24,
        alpha: 0,
        scale: 4.5,
        duration: 2200,
        ease: "Sine.easeOut",
        onComplete: () => puff.destroy(),
      });
    }
  }

  private updateGlows(): void {
    const t = this.scene.time.now / 1000;
    // Lamps burn brighter as the light goes.
    const boost = 1 + (this.night?.night ?? 0) * 1.6;
    for (const g of this.glows) g.img.setAlpha(Math.min(1, g.base * boost * (0.82 + 0.18 * Math.sin(t * 2.2 + g.phase))));
  }

  // ------------------------------------------------------------------ night

  private addNight(): void {
    this.shade = new NightShade(this.scene);
    this.lantern = this.scene.add.image(0, 0, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0xffc870).setScale(6).setAlpha(0).setDepth(LIGHT_DEPTH);
    if (this.biome === "iron-citadel") return;
    const rand = new Phaser.Math.RandomDataGenerator([`${this.layout.islandId}-flies`]);
    for (let i = 0; i < 14; i += 1) {
      const t = this.layout.trees[rand.between(0, Math.max(0, this.layout.trees.length - 1))] ?? this.layout.npc;
      const img = this.scene.add.image(t.x, t.y, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(0xd8ff7a).setScale(0.35).setAlpha(0).setDepth(LIGHT_DEPTH);
      this.fireflies.push({ img, x: t.x + rand.between(-60, 60), y: t.y - rand.between(10, 80), phase: rand.frac() * 6.28 });
    }
  }

  private addNightLight(x: number, y: number, scale: number, tint: number): void {
    const img = this.scene.add.image(x, y, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(scale).setAlpha(0).setDepth(LIGHT_DEPTH);
    this.nightLights.push({ img, base: 0.85, phase: (x * 0.017) % 6.28 });
  }

  private updateNight(dn: DayNight, px: number, footY: number): void {
    this.shade.update(dn);
    const t = this.scene.time.now / 1000;
    const dark = dn.night;
    for (const l of this.nightLights) l.img.setAlpha(dark * l.base * (0.9 + 0.1 * Math.sin(t * 3 + l.phase)));
    this.lantern.setPosition(px, footY - 40).setAlpha(dark * 0.55);
    this.beam?.tri.setPosition(this.beam.x, this.beam.y).setRotation(t * 0.9).setAlpha(dark * 0.2);
    for (const f of this.fireflies) {
      f.img.setPosition(f.x + Math.sin(t * 0.7 + f.phase) * 50, f.y + Math.cos(t * 0.9 + f.phase * 2) * 30);
      f.img.setAlpha(dark * (0.5 + 0.5 * Math.sin(t * 4 + f.phase)));
    }
    // The sun crosses from east to west: shadows fall west in the morning, east in the evening,
    // and stretch when it's low.
    const sunX = -Math.cos(dn.phase * Math.PI * 2);
    const len = 1 + (1 - Math.max(0, dn.sunHeight)) * 0.8;
    const fade = 1 - dark * 0.6;
    for (const sh of this.shadows) {
      sh.img.setX(sh.x + sunX * 14 * len).setScale(sh.sx * len, sh.img.scaleY);
      if (sh.img.getData("a") === undefined) sh.img.setData("a", sh.img.alpha);
      sh.img.setAlpha((sh.img.getData("a") as number) * fade);
    }
    for (const c of this.critters) {
      if (c.kind === "butterfly") c.sprite.setAlpha(1 - dark);
    }
  }

  private updateCritters(dt: number, px: number, footY: number): void {
    const s = dt / 1000;
    for (const c of this.critters) {
      c.t += dt;
      const sp = c.sprite;
      if (c.kind === "butterfly") {
        sp.x = c.home.x + Math.sin(c.t / 900) * 70 + Math.sin(c.t / 370) * 16;
        sp.y = c.home.y + Math.cos(c.t / 1300) * 40 + Math.sin(c.t / 210) * 6;
        const flap = Math.floor(c.t / 120) % 2;
        const base = Number(sp.frame.name.slice(9)) - (Number(sp.frame.name.slice(9)) % 2);
        sp.setFrame(`butterfly${base + flap}`).setDepth(depthAt(sp.y + 60));
      } else if (c.kind === "gull") {
        sp.x += c.vx * s;
        sp.y += Math.sin(c.t / 800) * 14 * s;
        sp.setFrame(`gull${Math.floor(c.t / 220) % 2}`).setFlipX(c.vx < 0);
        if (sp.x > Math.min(this.layout.mapWidth, 1400) || sp.x < -260) c.vx = -c.vx;
        c.shadow?.setPosition(sp.x + 50, sp.y + 150).setAlpha(0.2 * (1 - (this.night?.night ?? 0)));
      } else {
        // Crabs scuttle along the beach and hurry off when the captain comes close.
        const near = Math.abs(px - sp.x) < 140 && Math.abs(footY - sp.y) < 140;
        if (near) c.vy = footY > sp.y ? -160 : 160;
        else if (Math.floor(c.t / 2400) % 2 === 0) c.vy = Math.sin(c.t / 400) > 0 ? 40 : -40;
        else c.vy = 0;
        sp.y = Phaser.Math.Clamp(sp.y + c.vy * s, 120, this.layout.mapHeight - 120);
        sp.setFrame(`crab${c.vy !== 0 ? Math.floor(c.t / 100) % 2 : 0}`).setDepth(depthAt(sp.y + 10));
      }
    }
  }

  /** Tall art in front of the captain turns see-through so they're never lost behind it. */
  private updateFronts(px: number, footY: number): void {
    for (const obj of this.tall) {
      const halfW = obj.displayWidth / 2;
      const behind = footY < obj.y && footY > obj.y - obj.displayHeight - 40 && px > obj.x - halfW && px < obj.x + halfW;
      const target = behind ? 0.5 : 1;
      if (obj.alpha !== target) obj.setAlpha(Phaser.Math.Linear(obj.alpha, target, 0.25));
      if (Math.abs(obj.alpha - target) < 0.02) obj.setAlpha(target);
    }
  }

  private updateClouds(dt: number): void {
    const s = dt / 1000;
    for (const c of this.clouds) {
      c.x += 22 * s;
      if (c.x > this.layout.mapWidth + 400) c.x = -400;
    }
  }

  private updateZone(px: number, footY: number): void {
    const { layout } = this;
    const inside = (r: Rect) => px > r.x && px < r.x + r.w && footY > r.y && footY < r.y + r.h;
    const zone: Zone = inside(layout.compound)
      ? "fort"
      : inside(layout.garrison) || Math.hypot(px - layout.reinforceFrom.x, footY - layout.reinforceFrom.y) < 360
        ? "camp"
        : px < layout.favourNpc.x + 420
          ? "town"
          : "wilds";
    if (zone === this.zone) return;
    const first = this.zone === null;
    this.zone = zone;
    if (first) return;
    this.showBanner(ZONE_NAMES[this.biome][zone]);
  }

  private showBanner(text: string): void {
    for (const part of this.banner) part.destroy();
    // Plain screen-fixed objects: a container's scroll factor does not carry to its children.
    const ribbon = partyRibbon(this.scene, 640, 112, 300, 32);
    const label = partyText(this.scene, 640, 109, text, 22, PARTY_COLORS.cream);
    this.banner = [ribbon, label];
    for (const part of this.banner) {
      part.setScrollFactor(0).setDepth(990).setAlpha(0);
      this.scene.tweens.add({ targets: part, alpha: 1, y: part.y + 6, duration: 260, ease: "Back.easeOut" });
      this.scene.tweens.add({ targets: part, alpha: 0, delay: 1800, duration: 400, onComplete: () => part.destroy() });
    }
  }

  private updateSound(dt: number, px: number): void {
    this.timers.wave -= dt;
    if (this.timers.wave <= 0) {
      this.timers.wave = 3200 + Math.random() * 1600;
      const near = Phaser.Math.Clamp(1 - (px - SHORE_X) / 900, 0.15, 1);
      soundEngine.ambient("wave", near);
    }
    this.timers.sound -= dt;
    if (this.timers.sound <= 0) {
      this.timers.sound = 5000 + Math.random() * 5000;
      const sounds = this.mood.sounds;
      soundEngine.ambient(sounds[Math.floor(Math.random() * sounds.length)] ?? "gull", 0.7);
    }
  }
}

const ZONE_NAMES: Record<BiomeId, Record<Zone, string>> = {
  "lantern-harbor": { town: "LANTERN QUAY", wilds: "PALM WILDS", camp: "MARINE CAMP", fort: "HARBOR FORT" },
  "cinder-volcanic": { town: "ASH HAMLET", wilds: "CINDER FIELDS", camp: "MARINE CAMP", fort: "MAGMA FORT" },
  "bell-market": { town: "BELL BAZAAR", wilds: "ORCHARD PATH", camp: "MARINE CAMP", fort: "TOLL FORT" },
  "glass-reef": { town: "REEF VILLAGE", wilds: "CORAL FLATS", camp: "MARINE CAMP", fort: "GLASS FORT" },
  "mire-mangrove": { town: "STILT TOWN", wilds: "DEEP MIRE", camp: "MARINE CAMP", fort: "BOG FORT" },
  "iron-citadel": { town: "TURNCOAT ROW", wilds: "IRON SCRUB", camp: "ARMADA CAMP", fort: "IRON SPIRE" },
};
