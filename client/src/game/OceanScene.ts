import Phaser from "phaser";
import { claimIsland } from "../core/beacons";
import {
  CARGO_CAPACITY,
  GUST_MAX,
  GUST_READY,
  HOME_PORT_RADIUS,
  WORLD_RADIUS,
} from "../core/constants";
import {
  applyHullDamage,
  bankRun,
  bountyTier,
  cargoTrim,
  createRun,
  isSunk,
  sinkRun,
} from "../core/economy";
import { isRevealed, revealAround } from "../core/fog";
import { seasonFromDate } from "../core/season";
import { loadFog, saveFog, saveProfile } from "../core/storage";
import type { CaptainProfile, Island, RunState, World } from "../core/types";
import { ZONE_NAMES } from "../core/types";
import {
  astrolabeStats,
  platingStats,
  sunVaneStats,
  wingStats,
} from "../core/upgrades";
import { rivalRoster } from "../core/roster";
import { generateWorld, islandInReach, nearestIsland } from "../core/world";
import { clampToWorld, dist, inHomePort, oceanColor, zoneAt, zoneNameAt } from "../core/zones";
import { harbor, harborBank, harborPlant, harborSink, seaLink } from "../net/harbor";
import { bus, type DiscoveryPayload, type HudSnapshot } from "./eventBus";
import { drawOceanWaves, FogVeil } from "./mist";

interface Boat {
  handle: string;
  x: number;
  y: number;
  heading: number;
  speed: number;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  wake: { x: number; y: number }[];
  targetX: number;
  targetY: number;
  hull: number;
  gold: number;
  pennant?: Phaser.GameObjects.Image;
  emote?: Phaser.GameObjects.Text;
  emoteUntil: number;
  towCrate?: SalvageCrate;
  shipKey: string;
}

interface SalvageCrate {
  x: number;
  y: number;
  gold: number;
  sprite: Phaser.GameObjects.Image;
  towedBy: string | null;
}

const SHIP_KEYS = [
  "cutter-mira",
  "cutter-kairo",
  "cutter-tala",
  "cutter-solen",
  "cutter-renji",
  "cutter-nora",
  "cutter-veyra",
  "cutter-bryn",
];

export class OceanScene extends Phaser.Scene {
  profile!: CaptainProfile;
  run!: RunState;
  world!: World;
  revealed = new Set<string>();
  player!: Boat;
  bots: Boat[] = [];
  liveBoats: Boat[] = [];
  lastSeaSend = 0;
  runDiscoveries: { island_id: string; island_name: string }[] = [];
  pvpSalvaged = 0;
  crates: SalvageCrate[] = [];
  keys!: Record<string, Phaser.Input.Keyboard.Key>;
  joy = { x: 0, y: 0 };
  sailing = false;
  pausedModal = false;
  mapOpen = false;
  gustingUntil = 0;
  invulnUntil = 0;
  lastHud = 0;
  lastFogSave = 0;
  oceanGfx!: Phaser.GameObjects.Graphics;
  ribbonGfx!: Phaser.GameObjects.Graphics;
  mistVeil!: FogVeil;
  rippleSprites: Phaser.GameObjects.Image[] = [];
  islandSprites = new Map<string, Phaser.GameObjects.Container>();
  hazardSprites: Phaser.GameObjects.GameObject[] = [];
  cutterSprites: {
    sprite: Phaser.GameObjects.Image;
    light: Phaser.GameObjects.Image;
    patrol: World["cutters"][number];
  }[] = [];
  squallSprites: { gfx: Phaser.GameObjects.Ellipse; data: World["squalls"][number] }[] = [];
  portSprite!: Phaser.GameObjects.Container;
  hintText!: Phaser.GameObjects.Text;
  vaneRing!: Phaser.GameObjects.Arc;
  islandLabels = new Map<string, Phaser.GameObjects.Text>();
  discoveryIsland: Island | null = null;
  weeklyGold = 0;
  waypointSeen = new Set<string>();
  mobile = false;
  sunkLock = false;

  constructor() {
    super("ocean");
  }

  init(data: { profile: CaptainProfile }): void {
    this.profile = data.profile;
  }

  create(): void {
    this.mobile = this.scale.width < 820 || window.matchMedia("(pointer: coarse)").matches;
    const season = seasonFromDate();
    this.world = generateWorld(season.seed, season);
    this.revealed = loadFog(this.world.seasonId);
    this.run = createRun(this.profile.upgrades);
    this.weeklyGold = this.profile.lifetimeBanked;

    this.oceanGfx = this.add.graphics().setDepth(0);
    this.ribbonGfx = this.add.graphics().setDepth(41);
    this.mistVeil = new FogVeil(this);

    this.drawStaticWorld();
    this.spawnPlayer();
    this.spawnBots();
    this.spawnCutters();
    this.spawnSqualls();

    this.cameras.main.setBounds(-WORLD_RADIUS, -WORLD_RADIUS, WORLD_RADIUS * 2, WORLD_RADIUS * 2);
    this.cameras.main.startFollow(this.player.sprite, true, 0.12, 0.12);
    this.cameras.main.setZoom(this.mobile ? 1.12 : 1.28);
    this.cameras.main.setBackgroundColor(oceanColor(0, 0));

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error("Keyboard input missing");
    this.keys = keyboard.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,E,F,M,Q") as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;

    this.bindUi();
    this.exposeDebug();
    revealAround(this.revealed, 0, 0, 560);
    this.refreshMist();
    this.emitHud(true);
    bus.emit("screen", "port");
  }

  bindUi(): void {
    bus.on("ui:setSail", () => this.setSail());
    bus.on("ui:homePort", () => this.returnToPort(false));
    bus.on("ui:claim", () => this.tryClaim());
    bus.on("ui:keepSailing", () => {
      this.pausedModal = false;
      this.discoveryIsland = null;
      bus.emit("discovery", null);
    });
    bus.on("ui:gust", () => this.tryGust());
    bus.on("ui:broadside", () => this.tryBroadside());
    bus.on("ui:emote", (text) => {
      this.showEmote(this.player, text);
      seaLink.sendEmote(text);
    });
    bus.on("ui:toggleMap", () => {
      this.mapOpen = !this.mapOpen;
      this.emitHud(true);
    });
    bus.on("ui:joystick", (v) => {
      this.joy = v;
    });
    bus.on("ui:upgrade", () => {
      this.run.maxHull = platingStats(this.profile.upgrades.plating).maxHull;
      this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    });
    bus.on("profile", (profile) => {
      this.profile = profile;
      this.player.handle = profile.handle;
      this.player.label.setText(profile.handle);
      this.run.maxHull = platingStats(profile.upgrades.plating).maxHull;
      this.run.hull = Math.min(this.run.hull, this.run.maxHull);
    });
    bus.on("harbor", () => {
      if (harbor.awake) seaLink.connect(this.profile.handle);
    });
    if (harbor.awake) seaLink.connect(this.profile.handle);
  }

  setSail(): void {
    this.sailing = true;
    this.sunkLock = false;
    this.player.x = 40;
    this.player.y = 90;
    this.player.heading = Math.PI / 2;
    this.run = createRun(this.profile.upgrades);
    this.runDiscoveries = [];
    this.pvpSalvaged = 0;
    this.waypointSeen = new Set();
    if (harbor.awake) seaLink.connect(this.profile.handle);
    bus.emit("screen", "sail");
    this.toast("Tradewinds fill the sails. Chart the Sun-Mist!");
  }

  returnToPort(fromSink: boolean): void {
    if (!fromSink && this.run.unbankedGold > 0) {
      const payload = {
        banked_gold: this.run.unbankedGold,
        islands_charted: this.run.islandsLooted.length,
        pvp_salvaged: this.pvpSalvaged,
        discoveries: [...this.runDiscoveries],
        waypoint_passes: [...this.waypointSeen],
      };
      const banked = bankRun(this.profile, this.run);
      this.profile = banked.profile;
      this.weeklyGold += banked.bankedNow;
      this.run = banked.run;
      saveProfile(this.profile);
      bus.emit("profile", this.profile);
      this.toast(`Banked ${banked.bankedNow} G in the Safe Harbor.`);
      void harborBank(this.profile, payload).then((next) => {
        this.profile = next;
        saveProfile(this.profile);
        bus.emit("profile", this.profile);
      });
    } else {
      this.run = createRun(this.profile.upgrades);
    }
    this.sailing = false;
    this.player.x = 0;
    this.player.y = 40;
    bus.emit("screen", "port");
    this.emitHud(true);
  }

  spawnPlayer(): void {
    const sprite = this.add.image(0, 40, "cutter-albatross").setDepth(20).setScale(0.72);
    const label = this.add
      .text(0, 40, this.profile.handle, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "13px",
        color: "#183244",
        backgroundColor: "#FAF3E3",
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);
    this.vaneRing = this.add
      .circle(0, 40, sunVaneStats(this.profile.upgrades.vane).mistRadius, 0xffffff, 0)
      .setStrokeStyle(2, 0xfff6e3, 0.45)
      .setDepth(19);
    this.player = {
      handle: this.profile.handle,
      x: 0,
      y: 40,
      heading: Math.PI / 2,
      speed: 0,
      sprite,
      label,
      wake: [],
      targetX: 0,
      targetY: 0,
      hull: this.run.hull,
      gold: 0,
      emoteUntil: 0,
      shipKey: "cutter-albatross",
    };
    const vane = this.add.image(0, 0, "sun-vane").setDepth(21).setScale(0.55);
    vane.setName("player-vane");
  }

  spawnBots(): void {
    rivalRoster(this.profile.handle).forEach((handle, i) => {
      const island = this.world.islands[(i * 3) % this.world.islands.length];
      const nearPort = i < 3;
      const x = nearPort ? 180 + i * 70 : island ? island.x + 80 : 400 + i * 40;
      const y = nearPort ? -40 + i * 90 : island ? island.y + 40 : -200;
      const key = SHIP_KEYS[i % SHIP_KEYS.length] ?? "cutter-mira";
      const sprite = this.add.image(x, y, key).setDepth(18).setScale(0.64);
      const label = this.add
        .text(x, y, handle, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          color: "#183244",
          backgroundColor: "#FAF3E3",
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5, 1)
        .setDepth(22);
      const bot: Boat = {
        handle,
        x,
        y,
        heading: 0,
        speed: 90,
        sprite,
        label,
        wake: [],
        targetX: island?.x ?? 0,
        targetY: island?.y ?? 0,
        hull: 3,
        gold: 120 + i * 70,
        emoteUntil: 0,
        shipKey: key,
      };
      if (zoneAt(x, y) === 4) {
        bot.pennant = this.add.image(x, y, "bounty-pennant").setDepth(23).setScale(0.7);
      }
      this.bots.push(bot);
    });
  }

  spawnCutters(): void {
    for (const patrol of this.world.cutters) {
      const sprite = this.add.image(patrol.cx, patrol.cy, "cutter-ironclad").setDepth(17).setScale(0.78);
      const light = this.add.image(patrol.cx, patrol.cy, "searchlight").setDepth(6).setOrigin(0.08, 0.5);
      this.cutterSprites.push({ sprite, light, patrol });
    }
  }

  spawnSqualls(): void {
    for (const squall of this.world.squalls) {
      const gfx = this.add.ellipse(squall.x, squall.y, squall.radius * 2, squall.radius * 1.3, 0x3d5d78, 0.38);
      gfx.setDepth(5);
      gfx.setStrokeStyle(3, 0xf2b705, 0.55);
      this.squallSprites.push({ gfx, data: squall });
    }
  }

  drawStaticWorld(): void {
    this.portSprite = this.add.container(0, 0).setDepth(8);
    const port = this.add.image(0, 0, "home-port").setScale(1.15);
    this.portSprite.add(port);

    for (const island of this.world.islands) {
      const key =
        island.biome === "brass_observatory"
          ? "island-observatory"
          : island.biome === "obsidian_caldera"
            ? "island-caldera"
            : island.biome === "glacier_spire"
              ? "island-glacier"
              : "island-atoll";
      const container = this.add.container(island.x, island.y).setDepth(9);
      const body = this.add.image(0, 0, key).setScale(island.biome === "coral_atoll" ? 0.92 : 1);
      const chest = this.add.image(10, 18, "prop-chest").setScale(0.7);
      container.add([body, chest]);
      const globalBeacon = harbor.world?.discoveries.some((row) => row.island_id === island.id);
      if (this.profile.beacons[island.id] || globalBeacon) {
        container.add(this.add.image(-18, -10, "prop-beacon").setScale(0.8));
      }
      this.islandSprites.set(island.id, container);
      const ripple = this.add.image(island.x, island.y + 8, "island-ripple").setDepth(6).setAlpha(0.55);
      ripple.setData("phase", island.x * 0.01);
      this.rippleSprites.push(ripple);
      const tag = this.add
        .text(island.x, island.y + island.radius + 18, `${island.name} · +${island.chestGold}G`, {
          fontFamily: "Plus Jakarta Sans, sans-serif",
          fontSize: "12px",
          color: "#183244",
          backgroundColor: "#FAF3E3",
          padding: { x: 8, y: 3 },
        })
        .setOrigin(0.5, 0)
        .setDepth(42);
      this.islandLabels.set(island.id, tag);
    }

    for (const shoal of this.world.shoals) {
      const img = this.add.image(shoal.x, shoal.y, "hazard-shoal").setDepth(7).setScale(shoal.radius / 34);
      this.hazardSprites.push(img);
    }
    for (const geyser of this.world.geysers) {
      const img = this.add.image(geyser.x, geyser.y, "hazard-geyser").setDepth(7);
      img.setData("geyser", geyser);
      this.hazardSprites.push(img);
    }
    for (const gyre of this.world.gyres) {
      const img = this.add.image(gyre.x, gyre.y, "hazard-gyre").setDepth(4).setScale(gyre.radius / 90);
      img.setData("spin", true);
      this.hazardSprites.push(img);
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.drawOcean();
    this.drawRibbons();
    this.updateHazards(dt);
    this.updateBots(dt);
    this.updateLiveSailors();
    this.updateCutters();
    this.updateCrates(dt);

    if (this.sailing && !this.pausedModal && !this.sunkLock) {
      this.updatePlayer(dt);
      this.checkWorldInteractions(dt);
    } else {
      this.syncBoat(this.player);
    }

    this.updateMist();
    this.updateCameraMood();
    if (this.time.now - this.lastHud > 80) this.emitHud(false);
    if (this.time.now - this.lastFogSave > 2500) {
      saveFog(this.world.seasonId, this.revealed);
      this.lastFogSave = this.time.now;
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.M!)) {
      this.mapOpen = !this.mapOpen;
      this.emitHud(true);
    }
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.SPACE!)) this.tryGust();
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.E!)) this.tryClaim();
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.F!)) this.tryBroadside();
    if (this.sailing && Phaser.Input.Keyboard.JustDown(this.keys.Q!)) {
      this.showEmote(this.player, "Ahoy!");
      seaLink.sendEmote("Ahoy!");
    }
  }

  updatePlayer(dt: number): void {
    const wing = wingStats(this.profile.upgrades.wing);
    const trim = cargoTrim(this.run.cargo);
    let turn = 0;
    let thrust = 0.55;
    if (this.keys.A?.isDown || this.keys.LEFT?.isDown) turn -= 1;
    if (this.keys.D?.isDown || this.keys.RIGHT?.isDown) turn += 1;
    if (this.keys.W?.isDown || this.keys.UP?.isDown) thrust = 1;
    if (this.keys.S?.isDown || this.keys.DOWN?.isDown) thrust = 0.25;
    if (Math.hypot(this.joy.x, this.joy.y) > 0.12) {
      const desired = Math.atan2(this.joy.y, this.joy.x);
      this.player.heading = Phaser.Math.Angle.RotateTo(
        this.player.heading,
        desired,
        wing.turnRate * trim.turn * dt,
      );
      thrust = Math.min(1, Math.hypot(this.joy.x, this.joy.y));
    } else {
      this.player.heading += turn * wing.turnRate * trim.turn * dt;
    }

    const ribbon = this.ribbonBoost(this.player.x, this.player.y);
    const draft = this.draftBoost(this.player);
    const gust = this.time.now < this.gustingUntil ? 1.85 : 1;
    const tow = this.player.towCrate ? platingStats(this.profile.upgrades.plating).towFactor : 1;
    const target =
      wing.cruiseSpeed * trim.speed * thrust * ribbon * draft.speed * gust * tow;
    this.player.speed = Phaser.Math.Linear(this.player.speed, target, 1 - Math.pow(0.001, dt));
    this.player.x += Math.cos(this.player.heading) * this.player.speed * dt;
    this.player.y += Math.sin(this.player.heading) * this.player.speed * dt;
    const clamped = clampToWorld(this.player.x, this.player.y);
    this.player.x = clamped.x;
    this.player.y = clamped.y;
    this.pushFromIslands(this.player);
    this.recordWake(this.player);
    this.syncBoat(this.player);
    this.broadcastSea();

    if (ribbon > 1.05 || draft.active) {
      this.run.gust = Math.min(GUST_MAX, this.run.gust + (draft.active ? 28 : 16) * dt);
    } else {
      this.run.gust = Math.min(GUST_MAX, this.run.gust + 4 * dt);
    }

    const vane = sunVaneStats(this.profile.upgrades.vane);
    revealAround(this.revealed, this.player.x, this.player.y, vane.mistRadius);
  }

  visibleBotCount(): number {
    const live = seaLink.sailors.filter((sailor) => sailor.handle !== this.profile.handle).length;
    return Math.max(2, this.bots.length - live);
  }

  updateBots(dt: number): void {
    const visible = this.visibleBotCount();
    this.bots.forEach((bot, index) => {
      const show = index < visible;
      bot.sprite.setVisible(show);
      bot.label.setVisible(show);
      if (bot.pennant) bot.pennant.setVisible(show && zoneAt(bot.x, bot.y) === 4);
    });
    for (const bot of this.bots.slice(0, visible)) {
      if (dist(bot.x, bot.y, bot.targetX, bot.targetY) < 50) {
        const next = this.world.islands[Math.floor(Math.random() * this.world.islands.length)];
        if (next) {
          bot.targetX = next.x + (Math.random() * 80 - 40);
          bot.targetY = next.y + (Math.random() * 80 - 40);
        }
      }
      const desired = Math.atan2(bot.targetY - bot.y, bot.targetX - bot.x);
      bot.heading = Phaser.Math.Angle.RotateTo(bot.heading, desired, 2.2 * dt);
      const zone = zoneAt(bot.x, bot.y);
      bot.speed = 88 + zone * 8;
      bot.x += Math.cos(bot.heading) * bot.speed * dt;
      bot.y += Math.sin(bot.heading) * bot.speed * dt;
      const clamped = clampToWorld(bot.x, bot.y);
      bot.x = clamped.x;
      bot.y = clamped.y;
      this.recordWake(bot);
      this.syncBoat(bot);
      if (zone === 4 && !bot.pennant) {
        bot.pennant = this.add.image(bot.x, bot.y, "bounty-pennant").setDepth(23).setScale(0.7);
      }
      if (bot.pennant) {
        bot.pennant.setVisible(zone === 4);
        bot.pennant.setPosition(bot.x + 10, bot.y - 36);
      }
      if (bot.emote && this.time.now > bot.emoteUntil) {
        bot.emote.destroy();
        bot.emote = undefined;
      }
      if (Math.random() < 0.002) {
        this.showEmote(bot, Math.random() < 0.5 ? "Ahoy!" : "Draft me!");
      }
      if (zone === 4 && this.sailing && dist(bot.x, bot.y, this.player.x, this.player.y) < 90) {
        if (Math.random() < 0.01) this.hurtPlayer(0.35, `${bot.handle} fired a broadside!`);
      }
    }
  }

  updateLiveSailors(): void {
    for (const event of seaLink.takeEvents()) {
      if (event.type === "broadside" && event.target && seaLink.sailors.some((s) => s.id === event.target && s.handle === this.profile.handle)) {
        this.hurtPlayer(1, "A rival corsair fired a broadside!");
      }
      if (event.type === "emote" && event.id) {
        const boat = this.liveBoats.find((item) => item.shipKey === event.id);
        if (boat && event.text) this.showEmote(boat, event.text);
      }
    }
    const others = seaLink.sailors.filter((sailor) => sailor.handle !== this.profile.handle);
    const seen = new Set(others.map((sailor) => sailor.id));
    for (const boat of this.liveBoats) {
      if (!seen.has(boat.shipKey)) {
        boat.sprite.destroy();
        boat.label.destroy();
        boat.pennant?.destroy();
        boat.emote?.destroy();
      }
    }
    this.liveBoats = this.liveBoats.filter((boat) => seen.has(boat.shipKey));
    for (const sailor of others) {
      let boat = this.liveBoats.find((item) => item.shipKey === sailor.id);
      if (!boat) {
        boat = this.makeLiveBoat(sailor.id, sailor.handle, sailor.x, sailor.y);
        this.liveBoats.push(boat);
      }
      boat.x = sailor.x;
      boat.y = sailor.y;
      boat.heading = sailor.heading;
      boat.wake = sailor.wake ?? [];
      boat.gold = sailor.gold;
      this.syncBoat(boat);
      if (sailor.emote && this.time.now > boat.emoteUntil) this.showEmote(boat, sailor.emote);
      if (sailor.pennant || sailor.zone === 4) {
        if (!boat.pennant) boat.pennant = this.add.image(boat.x, boat.y, "bounty-pennant").setDepth(23).setScale(0.7);
        boat.pennant.setVisible(true);
        boat.pennant.setPosition(boat.x + 10, boat.y - 36);
      }
    }
  }

  makeLiveBoat(id: string, handle: string, x: number, y: number): Boat {
    const key = SHIP_KEYS[Math.abs(id.length + handle.length) % SHIP_KEYS.length] ?? "cutter-mira";
    const sprite = this.add.image(x, y, key).setDepth(18).setScale(0.66);
    const label = this.add
      .text(x, y, handle, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "12px",
        color: "#183244",
        backgroundColor: "#FFF6E3",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);
    return {
      handle,
      x,
      y,
      heading: 0,
      speed: 0,
      sprite,
      label,
      wake: [],
      targetX: x,
      targetY: y,
      hull: 3,
      gold: 0,
      emoteUntil: 0,
      shipKey: id,
    };
  }

  broadcastSea(): void {
    if (!this.sailing || !seaLink.connected) return;
    if (this.time.now - this.lastSeaSend < 90) return;
    this.lastSeaSend = this.time.now;
    seaLink.sendState({
      x: this.player.x,
      y: this.player.y,
      heading: this.player.heading,
      speed: this.player.speed,
      wake: this.player.wake.slice(-18),
      gold: this.run.unbankedGold,
      zone: zoneAt(this.player.x, this.player.y),
      pennant: zoneAt(this.player.x, this.player.y) === 4 && bountyTier(this.run.unbankedGold) !== "none",
    });
  }

  updateCutters(): void {
    const t = this.time.now / 1000;
    for (const cutter of this.cutterSprites) {
      const a = cutter.patrol.phase + t * cutter.patrol.speed;
      const x = cutter.patrol.cx + Math.cos(a) * cutter.patrol.radius;
      const y = cutter.patrol.cy + Math.sin(a) * cutter.patrol.radius;
      const heading = a + Math.PI / 2;
      cutter.sprite.setPosition(x, y);
      cutter.sprite.setRotation(heading + Math.PI / 2);
      cutter.light.setPosition(x, y);
      cutter.light.setRotation(heading);
      if (
        this.sailing &&
        this.time.now > this.invulnUntil &&
        dist(this.player.x, this.player.y, x, y) < 150
      ) {
        const ang = Math.atan2(this.player.y - y, this.player.x - x);
        const diff = Math.abs(Phaser.Math.Angle.Wrap(ang - heading));
        if (diff < 0.45) this.hurtPlayer(0.45, "Ironclad Cutter spotted your sails!");
      }
    }
  }

  updateHazards(dt: number): void {
    for (const sprite of this.hazardSprites) {
      const img = sprite as Phaser.GameObjects.Image;
      if (img.getData("spin")) img.rotation += dt * 1.4;
      const geyser = img.getData("geyser") as World["geysers"][number] | undefined;
      if (geyser) {
        const pulse = (Math.sin(this.time.now / 1000 / geyser.period * Math.PI * 2 + geyser.phase) + 1) / 2;
        img.setScale(0.85 + pulse * 0.45);
        img.setAlpha(0.55 + pulse * 0.45);
        if (this.sailing && pulse > 0.86 && dist(this.player.x, this.player.y, geyser.x, geyser.y) < geyser.radius) {
          this.player.x += Math.cos(this.player.heading) * 40 * dt * 8;
          this.player.y += Math.sin(this.player.heading) * 40 * dt * 8;
          this.hurtPlayer(0.25 * dt * 8, "Tide Geyser tossed the cutter!");
        }
      }
    }
    for (const gyre of this.world.gyres) {
      if (!this.sailing) continue;
      const d = dist(this.player.x, this.player.y, gyre.x, gyre.y);
      if (d < gyre.radius && this.time.now >= this.gustingUntil) {
        const pull = (1 - d / gyre.radius) * 70 * dt;
        this.player.x += ((gyre.x - this.player.x) / (d || 1)) * pull;
        this.player.y += ((gyre.y - this.player.y) / (d || 1)) * pull;
        this.player.heading += 1.8 * dt;
      }
    }
    for (const squall of this.squallSprites) {
      squall.data.x += squall.data.vx * dt;
      squall.data.y += squall.data.vy * dt;
      if (Math.hypot(squall.data.x, squall.data.y) > WORLD_RADIUS - 200) {
        squall.data.vx *= -1;
        squall.data.vy *= -1;
      }
      squall.gfx.setPosition(squall.data.x, squall.data.y);
      if (this.sailing && dist(this.player.x, this.player.y, squall.data.x, squall.data.y) < squall.data.radius) {
        this.player.heading += 0.8 * dt;
        if (Math.random() < 0.01) this.hurtPlayer(0.4, "Squall Front lightning struck!");
      }
    }
    if (!this.sailing) return;
    for (const shoal of this.world.shoals) {
      if (dist(this.player.x, this.player.y, shoal.x, shoal.y) < shoal.radius + 10) {
        const dmg = 0.55 * platingStats(this.profile.upgrades.plating).shoalDamage * dt * 3;
        this.hurtPlayer(dmg, "Coral Shoal scraped the hull!");
        this.player.speed *= 0.92;
      }
    }
  }

  updateCrates(_dt: number): void {
    for (const crate of this.crates) {
      if (crate.towedBy === this.player.handle) {
        crate.x = this.player.x - Math.cos(this.player.heading) * 46;
        crate.y = this.player.y - Math.sin(this.player.heading) * 46;
        this.player.towCrate = crate;
      } else if (crate.towedBy) {
        const bot = this.bots.find((b) => b.handle === crate.towedBy);
        if (bot) {
          crate.x = bot.x - Math.cos(bot.heading) * 46;
          crate.y = bot.y - Math.sin(bot.heading) * 46;
          bot.towCrate = crate;
        }
      }
      crate.sprite.setPosition(crate.x, crate.y);
    }
    void _dt;
  }

  checkWorldInteractions(_dt: number): void {
    if (inHomePort(this.player.x, this.player.y) && this.run.unbankedGold > 0) {
      if (this.player.towCrate) {
        this.pvpSalvaged += this.player.towCrate.gold;
      this.run.unbankedGold += this.player.towCrate.gold;
        this.player.towCrate.sprite.destroy();
        this.crates = this.crates.filter((c) => c !== this.player.towCrate);
        this.player.towCrate = undefined;
      }
      this.returnToPort(false);
      return;
    }

    for (const island of this.world.islands) {
      if (this.profile.beacons[island.id] && !this.waypointSeen.has(island.id)) {
        if (dist(this.player.x, this.player.y, island.x, island.y) < island.radius + 70) {
          this.waypointSeen.add(island.id);
        }
      }
    }

    const near = islandInReach(this.world, this.player.x, this.player.y, 36);
    if (near && !this.run.islandsLooted.includes(near.id) && !this.pausedModal) {
      this.openDiscovery(near);
    }

    for (const crate of this.crates) {
      if (!crate.towedBy && dist(this.player.x, this.player.y, crate.x, crate.y) < 42) {
        crate.towedBy = this.player.handle;
        this.player.towCrate = crate;
        this.toast("Salvage Tow-Line hooked. Haul it home!");
      }
    }
  }

  openDiscovery(island: Island): void {
    this.pausedModal = true;
    this.discoveryIsland = island;
    const payload: DiscoveryPayload = {
      islandId: island.id,
      name: island.name,
      zoneName: ZONE_NAMES[island.zone],
      landmarkIndex: island.landmarkIndex,
      landmarkCount: island.landmarkCount,
      lore: island.lore,
      chestGold: island.chestGold,
      waypointBonus: 15,
      firstCharted: !this.profile.beacons[island.id],
      plaque: `Plaque: ${this.profile.handle} · Voyage #${this.world.voyageNumber}`,
      previewGoldFrom: this.run.unbankedGold,
      previewGoldTo: this.run.unbankedGold + island.chestGold,
      cargo: this.run.cargo,
      cargoCap: CARGO_CAPACITY,
    };
    bus.emit("discovery", payload);
  }

  tryClaim(): void {
    const island =
      this.discoveryIsland ?? islandInReach(this.world, this.player.x, this.player.y, 40);
    if (!island) {
      const crate = this.crates.find(
        (c) => !c.towedBy && dist(this.player.x, this.player.y, c.x, c.y) < 50,
      );
      if (crate) {
        crate.towedBy = this.player.handle;
        this.player.towCrate = crate;
      }
      return;
    }
    const result = claimIsland(this.profile, this.run, island, `Voyage #${this.world.voyageNumber}`);
    if (result.cargoBlocked) {
      this.toast("Cargo Hold is full. Bank at Home Port!");
      return;
    }
    if (result.alreadyLooted) {
      this.toast("This chest is already aboard.");
      return;
    }
    this.profile = result.profile;
    this.run = result.run;
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    if (result.firstCharted) {
      this.runDiscoveries.push({ island_id: island.id, island_name: island.name });
      void harborPlant(island.id, island.name);
      seaLink.socket?.readyState === WebSocket.OPEN &&
        seaLink.socket.send(JSON.stringify({ type: "beacon", island_id: island.id, island_name: island.name }));
    }
    const container = this.islandSprites.get(island.id);
    if (container) container.add(this.add.image(-18, -10, "prop-beacon").setScale(0.8));
    this.pausedModal = false;
    this.discoveryIsland = null;
    bus.emit("discovery", null);
    this.toast(
      result.firstCharted
        ? `First Charted! +${result.chestGold} G and a Chart Beacon.`
        : `Chest hauled: +${result.chestGold} G`,
    );
  }

  tryGust(): void {
    if (!this.sailing || this.run.gust < GUST_READY) return;
    this.run.gust = Math.max(0, this.run.gust - 55);
    this.gustingUntil = this.time.now + 780;
    this.invulnUntil = this.time.now + 400;
    this.cameras.main.shake(120, 0.004);
  }

  tryBroadside(): void {
    if (!this.sailing || zoneAt(this.player.x, this.player.y) !== 4) {
      this.toast("Broadsides are only loosed in Corsair Reach.");
      return;
    }
    let hit: Boat | null = null;
    let best = 130;
    for (const bot of [...this.bots.slice(0, this.visibleBotCount()), ...this.liveBoats]) {
      const d = dist(this.player.x, this.player.y, bot.x, bot.y);
      if (d < best) {
        best = d;
        hit = bot;
      }
    }
    if (hit && this.liveBoats.includes(hit)) {
      seaLink.socket?.readyState === WebSocket.OPEN &&
        seaLink.socket.send(JSON.stringify({ type: "broadside", target: hit.shipKey, x: hit.x, y: hit.y }));
    }
    if (!hit) {
      this.toast("No rival cutter in broadside range.");
      return;
    }
    hit.hull -= 1;
    this.cameras.main.shake(80, 0.003);
    if (hit.hull <= 0) {
      const crate: SalvageCrate = {
        x: hit.x,
        y: hit.y,
        gold: Math.max(80, hit.gold),
        sprite: this.add.image(hit.x, hit.y, "salvage-crate").setDepth(16),
        towedBy: null,
      };
      this.crates.push(crate);
      hit.hull = 3;
      hit.gold = 90;
      const island = nearestIsland(this.world, hit.x, hit.y);
      hit.x = island?.x ?? 0;
      hit.y = (island?.y ?? 0) + 120;
      this.toast(`${hit.handle} struck their colors! Salvage crate adrift.`);
    } else {
      this.toast(`Broadside struck ${hit.handle}!`);
    }
  }

  hurtPlayer(amount: number, reason: string): void {
    if (this.time.now < this.invulnUntil || !this.sailing) return;
    this.run = applyHullDamage(this.run, amount);
    this.invulnUntil = this.time.now + 500;
    if (isSunk(this.run)) this.sinkPlayer(reason);
  }

  sinkPlayer(reason: string): void {
    this.sunkLock = true;
    const lost = this.run.unbankedGold;
    if (zoneAt(this.player.x, this.player.y) === 4 && lost > 0) {
      this.crates.push({
        x: this.player.x,
        y: this.player.y,
        gold: lost,
        sprite: this.add.image(this.player.x, this.player.y, "salvage-crate").setDepth(16),
        towedBy: null,
      });
    }
    const sunk = sinkRun(this.profile, this.run);
    this.profile = sunk.profile;
    this.run = sunk.run;
    saveProfile(this.profile);
    bus.emit("profile", this.profile);
    void harborSink(this.profile, {
      lost_gold: lost,
      islands_charted: this.run.islandsLooted.length,
      pvp_salvaged: this.pvpSalvaged,
    });
    bus.emit("toast", `${reason} Lost ${lost} unbanked Gold. Banked Gold is safe.`);
    bus.emit("screen", "sunk");
    this.time.delayedCall(1800, () => this.returnToPort(true));
  }

  ribbonBoost(x: number, y: number): number {
    const sight = sunVaneStats(this.profile.upgrades.vane).ribbonSight;
    const boost = wingStats(this.profile.upgrades.wing).ribbonBoost;
    for (const ribbon of this.world.ribbons) {
      if (dist(x, y, ribbon.points[0]?.x ?? 0, ribbon.points[0]?.y ?? 0) > sight + 800) continue;
      for (let i = 0; i < ribbon.points.length - 1; i += 1) {
        const a = ribbon.points[i]!;
        const b = ribbon.points[i + 1]!;
        if (pointToSegment(x, y, a.x, a.y, b.x, b.y) < ribbon.width * 0.55) return boost;
      }
    }
    return 1;
  }

  draftBoost(boat: Boat): { active: boolean; speed: number; label: string } {
    const radius = wingStats(this.profile.upgrades.wing).draftRadius;
    for (const other of [...this.bots, ...this.liveBoats]) {
      for (const p of other.wake) {
        if (dist(boat.x, boat.y, p.x, p.y) < radius) {
          return { active: true, speed: 1.18, label: `DRAFTING · ${other.handle}` };
        }
      }
    }
    return { active: false, speed: 1, label: "" };
  }

  recordWake(boat: Boat): void {
    boat.wake.push({ x: boat.x, y: boat.y });
    if (boat.wake.length > 18) boat.wake.shift();
    if (boat.wake.length % 2 === 0 && this.cameras.main.worldView.contains(boat.x, boat.y)) {
      const foam = this.add.image(boat.x, boat.y, "wake-foam").setDepth(3).setAlpha(0.55).setScale(0.7);
      this.tweens.add({
        targets: foam,
        alpha: 0,
        scale: 1.3,
        duration: 700,
        onComplete: () => foam.destroy(),
      });
    }
  }

  syncBoat(boat: Boat): void {
    boat.sprite.setPosition(boat.x, boat.y);
    boat.sprite.setRotation(boat.heading + Math.PI / 2);
    boat.label.setPosition(boat.x, boat.y - 52);
    if (boat === this.player) {
      const vane = this.children.getByName("player-vane") as Phaser.GameObjects.Image | null;
      if (vane) {
        vane.setPosition(
          boat.x + Math.cos(boat.heading) * 28,
          boat.y + Math.sin(boat.heading) * 28,
        );
        vane.rotation += 0.08;
      }
      this.vaneRing.setPosition(boat.x, boat.y);
      this.vaneRing.setRadius(sunVaneStats(this.profile.upgrades.vane).mistRadius);
      if (zoneAt(boat.x, boat.y) === 4 && bountyTier(this.run.unbankedGold) !== "none") {
        if (!boat.pennant) boat.pennant = this.add.image(boat.x, boat.y, "bounty-pennant").setDepth(23);
        boat.pennant.setVisible(true);
        boat.pennant.setPosition(boat.x + 8, boat.y - 38);
      } else if (boat.pennant) {
        boat.pennant.setVisible(false);
      }
    }
  }

  pushFromIslands(boat: Boat): void {
    for (const island of this.world.islands) {
      const d = dist(boat.x, boat.y, island.x, island.y);
      const min = island.radius * 0.72;
      if (d < min && d > 0.1) {
        const push = (min - d) / d;
        boat.x += (boat.x - island.x) * push;
        boat.y += (boat.y - island.y) * push;
      }
    }
    if (dist(boat.x, boat.y, 0, 0) < 36) {
      const d = dist(boat.x, boat.y, 0, 0) || 1;
      boat.x = (boat.x / d) * 36;
      boat.y = (boat.y / d) * 36;
    }
  }

  drawOcean(): void {
    const cam = this.cameras.main;
    const x = cam.worldView.x;
    const y = cam.worldView.y;
    const w = cam.worldView.width;
    const h = cam.worldView.height;
    this.oceanGfx.clear();
    this.oceanGfx.fillStyle(oceanColor(this.player.x, this.player.y), 1);
    this.oceanGfx.fillRect(x - 20, y - 20, w + 40, h + 40);
    drawOceanWaves(this.oceanGfx, new Phaser.Geom.Rectangle(x, y, w, h), this.time.now);
    this.oceanGfx.lineStyle(2, 0xe8fbff, 0.12);
    this.oceanGfx.strokeCircle(0, 0, HOME_PORT_RADIUS);
    for (const ripple of this.rippleSprites) {
      const phase = (ripple.getData("phase") as number) + this.time.now / 700;
      ripple.setScale(0.92 + Math.sin(phase) * 0.08);
      ripple.setAlpha(0.35 + (Math.sin(phase) + 1) * 0.12);
    }
  }

  drawRibbons(): void {
    this.ribbonGfx.clear();
    const t = this.time.now / 400;
    const sight = sunVaneStats(this.profile.upgrades.vane).ribbonSight;
    for (const ribbon of this.world.ribbons) {
      const first = ribbon.points[0];
      if (!first) continue;
      if (dist(this.player.x, this.player.y, first.x, first.y) > sight + 900) continue;
      this.ribbonGfx.lineStyle(26, 0x5be7c4, 0.34);
      this.strokeRibbon(ribbon.points);
      this.ribbonGfx.lineStyle(8, 0xf2b705, 0.28);
      this.strokeRibbon(ribbon.points);
      this.ribbonGfx.lineStyle(5, 0xe8fbff, 0.95);
      this.strokeDashed(ribbon.points, t);
    }
    const draft = this.draftBoost(this.player);
    if (draft.active) {
      this.ribbonGfx.lineStyle(6, 0x5be7c4, 0.55);
      this.ribbonGfx.beginPath();
      this.ribbonGfx.moveTo(this.player.x, this.player.y);
      const lead = this.bots.find((b) => draft.label.includes(b.handle));
      if (lead) this.ribbonGfx.lineTo(lead.x, lead.y);
      this.ribbonGfx.strokePath();
    }
    for (const crate of this.crates) {
      if (!crate.towedBy) continue;
      const owner = crate.towedBy === this.player.handle ? this.player : this.bots.find((b) => b.handle === crate.towedBy);
      if (!owner) continue;
      this.ribbonGfx.lineStyle(3, 0xf2b705, 0.9);
      this.ribbonGfx.lineBetween(owner.x, owner.y, crate.x, crate.y);
    }
  }

  strokeRibbon(points: { x: number; y: number }[]): void {
    if (points.length < 2) return;
    this.ribbonGfx.beginPath();
    this.ribbonGfx.moveTo(points[0]!.x, points[0]!.y);
    for (let i = 1; i < points.length; i += 1) this.ribbonGfx.lineTo(points[i]!.x, points[i]!.y);
    this.ribbonGfx.strokePath();
  }

  strokeDashed(points: { x: number; y: number }[], t: number): void {
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const len = dist(a.x, a.y, b.x, b.y);
      const steps = Math.max(2, Math.floor(len / 18));
      for (let s = 0; s < steps; s += 1) {
        if ((s + Math.floor(t)) % 2 === 0) continue;
        const u0 = s / steps;
        const u1 = Math.min(1, (s + 0.55) / steps);
        this.ribbonGfx.lineBetween(
          a.x + (b.x - a.x) * u0,
          a.y + (b.y - a.y) * u0,
          a.x + (b.x - a.x) * u1,
          a.y + (b.y - a.y) * u1,
        );
      }
    }
  }

  updateMist(): void {
    const vane = sunVaneStats(this.profile.upgrades.vane).mistRadius;
    this.mistVeil.update(this.revealed, this.player.x, this.player.y, vane);
    for (const [id, label] of this.islandLabels) {
      const island = this.world.islands.find((item) => item.id === id);
      if (!island) continue;
      const seen =
        isRevealed(this.revealed, island.x, island.y) ||
        dist(island.x, island.y, this.player.x, this.player.y) < vane + 40;
      label.setVisible(seen);
    }
  }

  refreshMist(): void {
    this.updateMist();
  }

  updateCameraMood(): void {
    this.cameras.main.setBackgroundColor(oceanColor(this.player.x, this.player.y));
  }

  showEmote(boat: Boat, text: string): void {
    boat.emote?.destroy();
    boat.emote = this.add
      .text(boat.x, boat.y - 62, text, {
        fontFamily: "Plus Jakarta Sans, sans-serif",
        fontSize: "13px",
        color: "#FAF3E3",
        backgroundColor: "#183244",
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(30);
    boat.emoteUntil = this.time.now + 1800;
  }

  toast(message: string): void {
    bus.emit("toast", message);
  }

  emitHud(force: boolean): void {
    void force;
    this.lastHud = this.time.now;
    const near = islandInReach(this.world, this.player.x, this.player.y, 50);
    const draft = this.draftBoost(this.player);
    const zone = zoneAt(this.player.x, this.player.y);
    const snap: HudSnapshot = {
      zoneName: zoneNameAt(this.player.x, this.player.y),
      zoneId: zone,
      liveSailors: Math.max(this.visibleBotCount() + this.liveBoats.length + 1, seaLink.live || 0),
      hearts: Math.ceil(this.run.hull),
      maxHearts: this.run.maxHull,
      unbankedGold: this.run.unbankedGold,
      bankedGold: this.profile.bankedGold,
      cargo: this.run.cargo,
      cargoCap: CARGO_CAPACITY,
      gust: this.run.gust,
      gustReady: this.run.gust >= GUST_READY,
      drafting: draft.active,
      draftLabel: draft.active ? `${draft.label} · GUST READY` : this.ribbonBoost(this.player.x, this.player.y) > 1 ? "RIDING WIND RIBBON" : "",
      nearIsland: Boolean(near),
      islandHint: near ? `${near.name} · +${near.chestGold}G` : "",
      inPort: inHomePort(this.player.x, this.player.y),
      pvp: zone === 4,
      towing: Boolean(this.player.towCrate),
      handle: this.profile.handle,
      astrolabeLevel: this.profile.upgrades.astrolabe,
      playerX: this.player.x,
      playerY: this.player.y,
      heading: this.player.heading,
      atlasRange: astrolabeStats(this.profile.upgrades.astrolabe).atlasRange,
      mapOpen: this.mapOpen,
      mobile: this.mobile,
    };
    bus.emit("hud", snap);
    this.game.registry.set("atlas", {
      world: this.world,
      revealed: this.revealed,
      player: { x: this.player.x, y: this.player.y, heading: this.player.heading },
      bots: [...this.bots, ...this.liveBoats].map((b) => ({ x: b.x, y: b.y, handle: b.handle })),
      beacons: this.profile.beacons,
      astrolabe: this.profile.upgrades.astrolabe,
    });
  }

  exposeDebug(): void {
    const api = {
      scene: this,
      setSail: () => this.setSail(),
      openPort: () => this.returnToPort(true),
      teleportToZone: (zone: 1 | 2 | 3 | 4) => {
        const island = this.world.islands.find((i) => i.zone === zone) ?? this.world.islands[0];
        if (!island) return;
        this.sailing = true;
        this.pausedModal = false;
        this.discoveryIsland = null;
        bus.emit("discovery", null);
        let px = island.x + island.radius + 96;
        let py = island.y + 28;
        let best = 9999;
        for (const ribbon of this.world.ribbons) {
          for (const point of ribbon.points) {
            const d = dist(point.x, point.y, island.x, island.y);
            if (d < best && d < 480) {
              best = d;
              px = point.x;
              py = point.y;
            }
          }
        }
        this.player.x = px;
        this.player.y = py;
        this.player.heading = -Math.PI / 2;
        const escort = this.bots[1] ?? this.bots[0];
        if (escort) {
          escort.x = this.player.x + 8;
          escort.y = this.player.y - 118;
          escort.heading = -Math.PI / 2;
          escort.speed = 40;
          escort.targetX = escort.x;
          escort.targetY = escort.y - 80;
          escort.wake = Array.from({ length: 14 }, (_, i) => ({
            x: escort.x,
            y: escort.y + 16 + i * 12,
          }));
        }
        const vane = sunVaneStats(this.profile.upgrades.vane).mistRadius;
        revealAround(this.revealed, this.player.x, this.player.y, vane + 20);
        revealAround(this.revealed, island.x, island.y, island.radius + 40);
        this.cameras.main.centerOn(this.player.x, this.player.y);
        bus.emit("screen", "sail");
      },
      discoverNearest: () => {
        const island = nearestIsland(this.world, this.player.x, this.player.y);
        if (!island) return;
        this.sailing = true;
        this.player.x = island.x + island.radius + 12;
        this.player.y = island.y;
        revealAround(this.revealed, island.x, island.y, 280);
        this.openDiscovery(island);
        bus.emit("screen", "sail");
      },
      discoverObservatory: () => {
        const island =
          this.world.islands.find((i) => i.biome === "brass_observatory") ?? this.world.islands[0];
        if (!island) return;
        this.sailing = true;
        this.pausedModal = false;
        this.player.x = island.x + 18;
        this.player.y = island.y + island.radius + 86;
        revealAround(this.revealed, island.x, island.y, island.radius + 160);
        revealAround(this.revealed, this.player.x, this.player.y, 240);
        this.cameras.main.centerOn(this.player.x, this.player.y);
        this.openDiscovery(island);
        bus.emit("screen", "sail");
      },
      getProfile: () => this.profile,
      getWorld: () => this.world,
      getBoatLabels: () => [
        this.player.label.text,
        ...this.bots.filter((bot) => bot.label.visible).map((bot) => bot.label.text),
        ...this.liveBoats.map((bot) => bot.label.text),
      ],
      plantAndBank: async () => {
        this.tryClaim();
        this.returnToPort(false);
      },
    };
    (window as unknown as { __galewake: typeof api }).__galewake = api;
  }
}

function pointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
