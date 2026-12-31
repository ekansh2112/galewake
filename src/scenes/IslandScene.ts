import Phaser from "phaser";
import { getBoss, getIsland } from "../core/worldData";
import type { IslandId, SaveState } from "../core/types";
import {
  type IslandLayout,
  type Rect,
  getIslandLayout,
  isOnPier,
  lineOfSight,
  rectContains,
  slideMove,
} from "../core/islandLayout";
import { computeKnockback, slashHitsTarget } from "../core/combatMath";
import { heatBribeCost, islandMarineCount, marineHitPoints } from "../core/heatAndChoices";
import { bossGateState, islandProgress } from "../core/bossApproach";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { FOOT_DASH_SPEED, FOOT_WALK_SPEED } from "../input/stickMath";
import { MARINE_PATROL_SPEED, frameDeltaMs, stepFootVelocity } from "../input/movement";
import {
  MARINE_HIT_RANGE,
  MARINE_NOTICE_MS,
  MARINE_RECOVER_MS,
  MARINE_SEARCH_MS,
  MARINE_STRIKE_RANGE,
  MARINE_VIEW_HALF_ANGLE,
  MARINE_WINDUP_MS,
  marineChaseSpeed,
  marineNoticeRange,
  marineSees,
} from "../input/marineAi";
import { LiveHud, echoChargeRatio, echoCooldownRatio, socketsShowSwap } from "../ui/liveHud";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";
import { FONT } from "../ui/fonts";
import { HUD_UI } from "../ui/layout";
import { PX_FONT } from "../v7/pixelUi";

type MarineState = "patrol" | "notice" | "chase" | "windup" | "recover" | "search" | "return";

interface Walker {
  sprite: Phaser.GameObjects.Image;
  alert: Phaser.GameObjects.Image;
  cone: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  route: { a: { x: number; y: number }; b: { x: number; y: number } };
  toB: boolean;
  facing: number;
  state: MarineState;
  stateMs: number;
  pauseMs: number;
  flashMs: number;
  provoked: boolean;
  /** Garrison and gate marines are always posted; reinforcements come and go with Heat. */
  posted: boolean;
  lastSeen: { x: number; y: number };
  sees: boolean;
}

interface IslandNpc {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  kind: "lead" | "favour" | "lore";
  rumor: string | null;
  name: string;
}

interface LootDrop {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  gold: number;
}

/** Mud flats slow the captain to half speed. */
const MUD_SLOW = 0.5;
const PICKUP_RANGE = 44;
const GROUND_TILES = ["px_water_tile", "px_sand_tile", "px_grass_tile", "px_cobble_tile", "px_foam_tile"] as const;

export class IslandScene extends Phaser.Scene {
  private islandId: IslandId = "lantern-quay";
  private layout!: IslandLayout;
  private controls!: GameControls;
  private hud!: LiveHud;
  private overlays!: OverlayLayer;
  private player!: Phaser.GameObjects.Image;
  private ship!: Phaser.GameObjects.Image;
  private facing: "down" | "up" | "left" | "right" = "down";
  private attackCd = 0;
  private dashMs = 0;
  private dashCd = 0;
  private swingMs = 0;
  private lastDamage = 0;
  private walkBob = 0;
  /** Visual-only bounce of the captain sprite; kept out of the position used for walls. */
  private bobOffset = 0;
  private footVx = 0;
  private footVy = 0;
  private walkStep = 0;
  private ripples: Phaser.GameObjects.Image[] = [];
  private npcs: IslandNpc[] = [];
  private guards: Walker[] = [];
  private crates: Phaser.GameObjects.Image[] = [];
  private drops: LootDrop[] = [];
  private sigilSprites = new Map<string, Phaser.GameObjects.Image>();
  private itemSprite: Phaser.GameObjects.Image | null = null;
  private gateArt: Phaser.GameObjects.Image[] = [];
  private gateLabel: Phaser.GameObjects.Text | null = null;
  private gateOpen = false;
  private ambushDone = false;
  private prompt: string | null = null;
  private queuedAttack = false;
  private queuedDash = false;
  private queuedEcho = false;
  private queuedTalk = false;
  private lootPopup: string | null = null;
  private lootPopupMs = 0;
  private lootText: Phaser.GameObjects.Text | null = null;
  private slashFx: Phaser.GameObjects.Image | null = null;
  private defeated = false;
  private snap!: SaveState;

  constructor() {
    super("island");
  }

  create(): void {
    this.islandId = runtime.pendingIsland ?? "lantern-quay";
    this.layout = getIslandLayout(this.islandId);
    runtime.sceneKey = "island";
    runtime.overlay = "none";
    runtime.dialogue = null;
    this.npcs = [];
    this.guards = [];
    this.crates = [];
    this.drops = [];
    this.ripples = [];
    this.sigilSprites = new Map();
    this.glows = new Map();
    this.itemSprite = null;
    this.gateArt = [];
    this.gateLabel = null;
    this.ambushDone = false;
    this.prompt = null;
    this.facing = "down";
    this.walkBob = 0;
    this.bobOffset = 0;
    this.footVx = 0;
    this.footVy = 0;
    this.walkStep = 0;
    this.swingMs = 0;
    this.lastDamage = 0;
    this.lootPopup = runtime.islandNotice;
    this.lootPopupMs = runtime.islandNotice ? 2400 : 0;
    runtime.islandNotice = null;
    this.lootText = null;
    this.defeated = false;
    const session = runtime.requireSession();
    session.setMode("foot");
    this.snap = session.snapshot;
    this.gateOpen = bossGateState(this.snap, this.islandId).open;
    soundEngine.playMusic("island");
    this.cameras.main.setBackgroundColor("#1d89ab");
    this.buildMap();
    const layout = this.layout;
    this.player = this.add.image(layout.spawn.x, layout.spawn.y, "px_captain_down_0").setScale(4.4).setDepth(40);
    this.cameras.main.setBounds(0, 0, layout.mapWidth, layout.mapHeight);
    this.cameras.main.startFollow(this.player, true, 0.14, 0.14);
    this.cameras.main.setDeadzone(72, 48);
    this.controls = new GameControls(this);
    this.hud = new LiveHud(this);
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();
  }

  update(_time: number, delta: number): void {
    const session = runtime.requireSession();
    const dt = frameDeltaMs(delta);
    session.tick(dt);
    // One copy of the save per frame; snapshot clones the whole state.
    this.snap = session.snapshot;
    this.controls.hideTouch = runtime.overlay !== "none";
    this.controls.showSwap = socketsShowSwap();
    this.controls.showInteract = this.prompt !== null && runtime.overlay === "none";
    this.controls.update(dt);
    const input = this.controls.poll();
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.dashMs = Math.max(0, this.dashMs - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.swingMs = Math.max(0, this.swingMs - dt);
    this.lootPopupMs = Math.max(0, this.lootPopupMs - dt);
    if (this.lootPopupMs <= 0) this.lootPopup = null;
    if (this.slashFx) {
      this.slashFx.setAlpha(Math.max(0, this.swingMs / 420));
      if (this.swingMs <= 0) {
        this.slashFx.destroy();
        this.slashFx = null;
      }
    }

    if (runtime.overlay === "none" && !this.defeated) {
      if (input.log) runtime.overlay = "log";
      if (input.build) runtime.overlay = "build";
      if (input.swap) session.swapEchoSockets();
      this.walk(input.axisX, input.axisY, dt);
      if (input.dash || this.queuedDash) this.tryDash();
      if (input.attack || this.queuedAttack) this.slash();
      if (input.echo || this.queuedEcho) this.fireEcho();
      if (input.interact || this.queuedTalk) this.interact();
    } else if (runtime.overlay === "dialogue" && (input.interact || this.queuedTalk)) {
      runtime.overlay = "none";
    }
    this.queuedAttack = false;
    this.queuedDash = false;
    this.queuedEcho = false;
    this.queuedTalk = false;

    this.updateGuards(dt);
    this.updateDrops();
    this.updatePickups();
    this.updateGate();
    this.updateAmbush();
    this.updateHazards();
    this.updateRipples();
    this.updatePrompt();
    this.syncHeatSpawns();
    this.checkDefeat();
    this.renderHud();
    this.overlays.refresh();
    runtime.publishInspection(this.inspect());
  }

  // ---------------------------------------------------------------- map

  private buildMap(): void {
    const island = getIsland(this.islandId);
    const layout = this.layout;
    this.paintGround(island.biome, layout);
    this.drawPier(layout);
    this.ship = this.add
      .image(layout.ship.x, layout.ship.y, "px_player_sloop")
      .setScale(3)
      .setRotation(1.57)
      .setDepth(22);
    this.add
      .image((layout.ship.x + layout.pier.x) / 2 + 8, layout.ship.y - 6, "px_mooring_rope")
      .setScale(2.2)
      .setDepth(23);

    for (const house of layout.houses) {
      this.buildHouse(house.x, house.y, house.redRoof);
    }
    this.drawLandmarks(island.biome);
    this.drawHazards();
    this.drawFences();
    this.drawWalls();
    this.drawCamp();

    for (const bush of layout.bushes) {
      this.add.image(bush.x, bush.y, "tiny_town", 5).setScale(2.4).setDepth(20);
    }
    const tree = island.biome === "mire-mangrove" ? "px_mangrove" : island.biome === "glass-reef" ? "px_coral" : "px_palm_tree";
    for (const t of layout.trees) {
      this.add.image(t.x, t.y, tree).setScale(2.4).setDepth(24);
    }

    this.spawnNpcs(island);

    for (const chestPos of layout.chests) {
      const chest = this.add.image(chestPos.x, chestPos.y, "px_chest").setScale(2.8).setDepth(26);
      this.crates.push(chest);
    }

    const progress = islandProgress(this.snap, this.islandId);
    for (const sigil of layout.sigils) {
      if (progress.sigils.includes(sigil.source)) continue;
      this.glow(sigil.x, sigil.y, 0xffd34d, sigil.source);
      const sprite = this.add.image(sigil.x, sigil.y, "tiny_dungeon", 102).setScale(3.6).setTint(0xffe08a).setDepth(27);
      this.tweens.add({ targets: sprite, y: sigil.y - 8, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.sigilSprites.set(sigil.source, sprite);
    }
    if (!progress.itemFound) {
      this.glow(layout.favourItem.x, layout.favourItem.y, 0x8ef7ff, "item");
      this.itemSprite = this.add
        .image(layout.favourItem.x, layout.favourItem.y, "tiny_town", layout.favour.itemFrame)
        .setScale(2.8)
        .setDepth(27);
    }

    this.drawBossApproach();
    this.syncHeatSpawns(true);
  }

  private glows = new Map<string, Phaser.GameObjects.Image>();

  /** A soft pulsing light under a pickup so it reads from a distance. */
  private glow(x: number, y: number, color: number, key: string): void {
    const light = this.add.image(x, y + 6, "soft_particle").setScale(2.2).setTint(color).setAlpha(0.55).setDepth(26);
    light.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: light, alpha: 0.2, scale: 2.8, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
    this.glows.set(key, light);
  }

  private dropGlow(key: string): void {
    this.glows.get(key)?.destroy();
    this.glows.delete(key);
  }

  /**
   * Ground is one tilemap of 48 px tiles (the 32 px art drawn at the same 3x pixel scale as
   * the rest of the island). About 400 tiles fill a screen; 16 px tiles needed 3,600 and
   * doubled the frame time on slow GPUs.
   */
  private paintGround(biome: string, layout: IslandLayout): void {
    const tile = 48;
    if (!this.textures.exists("isl_ground")) {
      const tex = this.textures.createCanvas("isl_ground", tile * GROUND_TILES.length, tile);
      const ctx = tex?.getContext();
      if (tex && ctx) {
        ctx.imageSmoothingEnabled = false;
        GROUND_TILES.forEach((key, i) => {
          const src = this.textures.get(key).getSourceImage() as HTMLCanvasElement;
          const foam = key === "px_foam_tile";
          ctx.drawImage(src, 0, 0, src.width, src.height, i * tile, foam ? 12 : 0, tile, foam ? 24 : tile);
        });
        tex.refresh();
      }
    }
    const cols = Math.ceil(layout.mapWidth / tile);
    const rows = Math.ceil(layout.mapHeight / tile);
    const map = this.make.tilemap({ tileWidth: tile, tileHeight: tile, width: cols, height: rows });
    const tiles = map.addTilesetImage("isl_ground", "isl_ground", tile, tile, 0, 0);
    if (!tiles) return;
    const ground = map.createBlankLayer("ground", tiles, 0, 0)?.setDepth(1);
    const foam = map.createBlankLayer("foam", tiles, 0, 0)?.setDepth(4).setAlpha(0.85);
    const onPath = (x: number, y: number) => layout.paths.some((p) => rectContains(p, x, y));
    const town: Rect = { x: 260, y: layout.npc.y - 420, w: layout.favourNpc.x + 520 - 260, h: 760 };
    for (let row = 0; row < rows; row += 1) {
      // The drawn shore never reaches past the water's edge that blocks walking (x 200).
      const shore = 172 + Math.round(Math.sin(row * 1.7) * 26);
      for (let col = 0; col < cols; col += 1) {
        const x = col * tile + tile / 2;
        const y = row * tile + tile / 2;
        let index = 2;
        if (x < shore) index = 0;
        else if (x < shore + 56) index = 1;
        else if (onPath(x, y)) index = 3;
        else if (biome === "bell-market" && rectContains(town, x, y)) index = 3;
        else if (biome === "cinder-volcanic") index = (col + row) % 3 === 0 ? 1 : 2;
        else if (biome === "iron-citadel" && (col + row) % 4 === 0) index = 3;
        ground?.putTileAt(index, col, row);
        if (index === 0 && x + tile >= shore) foam?.putTileAt(4, col, row);
        if (index === 0 && (col + row) % 3 === 0) {
          const ripple = this.add.image(x, y, "px_wave_crest").setScale(2).setDepth(3).setAlpha(0.7);
          ripple.setData("baseX", x);
          this.ripples.push(ripple);
        }
      }
    }
  }

  private drawLandmarks(biome: string): void {
    const layout = this.layout;
    const near = (dx: number, dy: number) => ({ x: layout.npc.x + dx, y: layout.npc.y + dy });
    if (biome === "bell-market") {
      for (const dx of [-120, 80, 280]) {
        const p = near(dx, 150);
        this.add.image(p.x, p.y, "px_market_stall").setScale(3).setDepth(26);
      }
    }
    if (biome === "glass-reef") {
      const p = near(320, -260);
      this.add.image(p.x, p.y, "px_shrine_pedestal").setScale(2.6).setDepth(26);
    }
    if (biome === "mire-mangrove") {
      for (const dx of [-80, 360]) {
        const p = near(dx, -150);
        this.add.image(p.x, p.y, "px_swamp_lantern").setScale(2.3).setDepth(24);
      }
    }
    if (biome === "iron-citadel") {
      this.add.image(layout.reinforceFrom.x + 120, layout.reinforceFrom.y + 140, "px_cannon_fort").setScale(2.6).setDepth(24);
    }
    if (biome === "lantern-harbor") {
      this.add.image(layout.npc.x + 420, layout.npc.y + 200, "px_lighthouse_harbor").setScale(2.6).setDepth(24);
    }
    // Lantern posts along the main road.
    const road = layout.paths[0]!;
    for (let x = 400; x < road.x + road.w - 100; x += 420) {
      this.add.image(x, road.y - 18, "px_lantern_post").setScale(2.2).setDepth(23);
    }
  }

  private drawHazards(): void {
    for (const hz of this.layout.hazards) {
      const horizontal = hz.w >= hz.h;
      const step = 48;
      const count = Math.max(1, Math.round((horizontal ? hz.w : hz.h) / step));
      for (let i = 0; i < count; i += 1) {
        const cx = horizontal ? hz.x + step / 2 + i * step : hz.x + hz.w / 2;
        const cy = horizontal ? hz.y + hz.h / 2 : hz.y + step / 2 + i * step;
        if (hz.kind === "lava") {
          this.add.image(cx, cy, "px_lava_pool").setDisplaySize(56, 44).setDepth(18);
        } else if (hz.kind === "shards") {
          this.add.image(cx, cy, "tiny_dungeon", 41).setScale(3).setDepth(18);
        } else {
          this.add.image(cx, cy, "tiny_dungeon", 12).setScale(3).setDepth(18).setAlpha(0.9);
        }
      }
    }
  }

  private drawFences(): void {
    for (const f of this.layout.fences) {
      const horizontal = f.w >= f.h;
      const len = horizontal ? f.w : f.h;
      for (let d = 24; d < len; d += 48) {
        const x = horizontal ? f.x + d : f.x + f.w / 2;
        const y = horizontal ? f.y + f.h / 2 : f.y + d;
        this.add.image(x, y, "tiny_town", horizontal ? 81 : 59).setScale(3).setDepth(25);
      }
    }
  }

  private drawWalls(): void {
    for (const w of this.layout.walls) {
      const horizontal = w.w >= w.h;
      const len = horizontal ? w.w : w.h;
      for (let d = 24; d < len; d += 48) {
        const x = horizontal ? w.x + d : w.x + w.w / 2;
        const y = horizontal ? w.y + w.h / 2 : w.y + d;
        this.add.image(x, y, "tiny_town", horizontal ? 100 : 126).setScale(3).setDepth(25);
      }
    }
  }

  private drawCamp(): void {
    const layout = this.layout;
    layout.campProps.forEach((p, i) => {
      this.add.image(p.x + 14, p.y + 24, "px_barrel").setScale(2.4).setDepth(26);
      this.add.image(p.x + 42, p.y + 24, i % 2 ? "px_barrel" : "px_crate").setScale(2.4).setDepth(26);
    });
    this.add.image(layout.garrison.x + 70, layout.garrison.y - 20, "px_armada_banner").setScale(2.4).setDepth(26);
    this.label(layout.garrison.x + layout.garrison.w / 2, layout.garrison.y - 34, "ARMADA GARRISON", "#fca5a5");
  }

  private drawBossApproach(): void {
    const layout = this.layout;
    const boss = getBoss(getIsland(this.islandId).bossId);
    const gate = layout.gateCollider;
    for (let x = gate.x + 24; x < gate.x + gate.w; x += 48) {
      this.gateArt.push(this.add.image(x, gate.y + gate.h / 2, "tiny_town", 112).setScale(3).setDepth(25));
    }
    this.gateLabel = this.label(layout.bossGate.x, gate.y - 16, "", "#fde047");
    this.refreshGateArt();

    this.add.image(layout.bossDoor.x - 24, layout.bossDoor.y, "tiny_dungeon", 46).setScale(3).setDepth(25);
    this.add.image(layout.bossDoor.x + 24, layout.bossDoor.y, "tiny_dungeon", 47).setScale(3).setDepth(25);
    this.add.image(layout.bossDoor.x - 90, layout.bossDoor.y - 10, "px_armada_banner").setScale(2.4).setDepth(25);
    this.add.image(layout.bossDoor.x + 90, layout.bossDoor.y - 10, "px_armada_banner").setScale(2.4).setDepth(25);
    this.label(layout.bossDoor.x, layout.bossDoor.y - 54, boss.name.toUpperCase(), "#fde047");

    this.add.image(layout.ferry.x, layout.ferry.y, "tiny_town", 83).setScale(3).setDepth(25);
    this.label(layout.ferry.x, layout.ferry.y - 40, "FERRY", "#c7f9ff");
  }

  private refreshGateArt(): void {
    const state = bossGateState(this.snap, this.islandId);
    for (const art of this.gateArt) art.setFrame(this.gateOpen ? 113 : 112);
    const text = this.gateOpen
      ? "GATE OPEN"
      : state.blockedBy === "claims"
        ? `BEAT 3 BOSSES FIRST · ${state.claims}/3`
        : `BOSS GATE · ${state.sigils}/${state.need} WAKE SIGILS`;
    this.gateLabel?.setText(text);
  }

  private label(x: number, y: number, text: string, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, {
        fontFamily: PX_FONT,
        fontSize: FONT.hud,
        fontStyle: "bold",
        color,
        stroke: "#09101a",
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(30);
  }

  private spawnNpcs(island: ReturnType<typeof getIsland>): void {
    const layout = this.layout;
    const choice = island.choices[0];
    const lead =
      island.biome === "lantern-harbor"
        ? this.add.image(layout.npc.x, layout.npc.y, "px_npc_dockmother").setScale(4.2).setDepth(35)
        : this.add.image(layout.npc.x, layout.npc.y, "tiny_dungeon", 86).setScale(3.4).setDepth(35);
    this.addNpc(lead, layout.npc, "lead", choice?.npcName ?? "Harbor Voice", null);

    const f = layout.favour;
    const favour =
      f.sprite.sheet === "px"
        ? this.add.image(layout.favourNpc.x, layout.favourNpc.y, String(f.sprite.frame)).setScale(4.2).setDepth(35)
        : this.add.image(layout.favourNpc.x, layout.favourNpc.y, "tiny_dungeon", Number(f.sprite.frame)).setScale(3.4).setDepth(35);
    this.addNpc(favour, layout.favourNpc, "favour", f.npcName, null);

    for (const extra of layout.extraNpcs) {
      const sprite = this.add.image(extra.x, extra.y, extra.sprite).setScale(4.2).setDepth(35);
      this.addNpc(sprite, extra, "lore", extra.name, extra.rumor);
    }
  }

  private addNpc(
    sprite: Phaser.GameObjects.Image,
    at: { x: number; y: number },
    kind: IslandNpc["kind"],
    name: string,
    rumor: string | null,
  ): void {
    this.npcs.push({ sprite, x: at.x, y: at.y, kind, rumor, name });
    this.add.image(at.x + 8, at.y - 52, "px_talk_badge").setScale(2.2).setDepth(45);
  }

  private drawPier(layout: IslandLayout): void {
    const pier = layout.pier;
    for (let x = pier.x; x < pier.x + pier.w; x += 48) {
      for (let y = pier.y; y < pier.y + pier.h; y += 32) {
        this.add.image(x + 24, y + 16, "px_pier_deck").setDepth(12);
      }
    }
    for (const post of [
      { x: pier.x + 8, y: pier.y + 8 },
      { x: pier.x + 8, y: pier.y + pier.h - 4 },
      { x: pier.x + pier.w - 10, y: pier.y + 8 },
      { x: pier.x + pier.w - 10, y: pier.y + pier.h - 4 },
      { x: pier.x + pier.w / 2, y: pier.y - 2 },
      { x: pier.x + pier.w / 2, y: pier.y + pier.h + 6 },
    ]) {
      this.add.image(post.x, post.y, "px_dock_post").setScale(1.6).setDepth(13);
    }
  }

  private updateRipples(): void {
    const t = this.time.now / 400;
    const view = this.cameras.main.worldView;
    for (let i = 0; i < this.ripples.length; i += 1) {
      const ripple = this.ripples[i];
      if (!ripple || ripple.y < view.y - 32 || ripple.y > view.bottom + 32) continue;
      const baseX = Number(ripple.getData("baseX") ?? ripple.x);
      ripple.x = baseX + Math.sin(t + i) * 3;
      ripple.setAlpha(0.35 + (Math.sin(t * 1.4 + i) + 1) * 0.25);
    }
  }

  private buildHouse(x: number, y: number, redRoof: boolean): void {
    const rTop = redRoof ? [52, 53, 53, 54] : [48, 49, 49, 50];
    const rBot = redRoof ? [64, 65, 65, 66] : [60, 61, 61, 62];
    const wall = redRoof ? [72, 73, 73, 75] : [76, 77, 77, 79];
    const door = redRoof ? [84, 85, 84, 84] : [88, 89, 88, 88];
    for (let i = 0; i < 4; i += 1) {
      this.add.image(x + i * 48 + 24, y + 24, "tiny_town", rTop[i] ?? 52).setScale(3).setDepth(25);
      this.add.image(x + i * 48 + 24, y + 72, "tiny_town", rBot[i] ?? 64).setScale(3).setDepth(25);
      this.add.image(x + i * 48 + 24, y + 120, "tiny_town", wall[i] ?? 72).setScale(3).setDepth(24);
      this.add.image(x + i * 48 + 24, y + 168, "tiny_town", door[i] ?? 84).setScale(3).setDepth(24);
    }
  }

  // ---------------------------------------------------------------- captain

  private facingVec(): { x: number; y: number } {
    if (this.facing === "left") return { x: -1, y: 0 };
    if (this.facing === "right") return { x: 1, y: 0 };
    if (this.facing === "up") return { x: 0, y: -1 };
    return { x: 0, y: 1 };
  }

  private inMud(x: number, y: number): boolean {
    return this.layout.hazards.some((hz) => hz.kind === "mud" && rectContains(hz, x, y));
  }

  private walk(axisX: number, axisY: number, dt: number): void {
    const layout = this.layout;
    // Take last frame's bounce back out first. It used to be added to the real position
    // every frame and could drift the captain a few pixels into a wall, stuck.
    this.player.y -= this.bobOffset;
    this.bobOffset = 0;
    const mud = this.inMud(this.player.x, this.player.y) ? MUD_SLOW : 1;
    const top = (this.dashMs > 0 ? FOOT_DASH_SPEED : FOOT_WALK_SPEED) * mud;
    const vel = stepFootVelocity(this.footVx, this.footVy, axisX * top, axisY * top, dt);
    this.footVx = vel.vx;
    this.footVy = vel.vy;
    const stepX = vel.vx * (dt / 1000);
    const stepY = vel.vy * (dt / 1000);
    // Split long low-fps steps so a dash cannot skip through a tree collider.
    const steps = Math.max(1, Math.ceil(Math.hypot(stepX, stepY) / 24));
    let next = { x: this.player.x, y: this.player.y };
    for (let i = 0; i < steps; i += 1) {
      next = slideMove(layout, next.x, next.y, next.x + stepX / steps, next.y + stepY / steps, 16, this.gateOpen);
    }
    // A wall stops the captain; don't keep pushing into it.
    if (Math.abs(next.x - this.player.x) < Math.abs(stepX) * 0.5) this.footVx = 0;
    if (Math.abs(next.y - this.player.y) < Math.abs(stepY) * 0.5) this.footVy = 0;
    this.player.setPosition(next.x, next.y);
    const moving = axisX !== 0 || axisY !== 0;
    if (moving) {
      this.walkBob += dt / 90;
      this.walkStep = Math.floor(this.walkBob) % 2;
      if (Math.abs(axisX) >= Math.abs(axisY)) {
        this.facing = axisX >= 0 ? "right" : "left";
      } else {
        this.facing = axisY >= 0 ? "down" : "up";
      }
    } else {
      this.walkStep = 0;
    }
    const frame =
      this.facing === "up"
        ? `px_captain_up_${this.walkStep}`
        : this.facing === "down"
          ? `px_captain_down_${this.walkStep}`
          : `px_captain_side_${this.walkStep}`;
    this.player.setTexture(frame);
    this.player.setFlipX(this.facing === "left");
    this.player.setAlpha(this.dashMs > 0 ? 0.55 : 1);
    if (moving) {
      this.bobOffset = Math.sin(this.walkBob) * 1.2;
      this.player.y += this.bobOffset;
    }
  }

  private tryDash(): void {
    if (this.dashCd > 0) return;
    this.dashMs = 220;
    this.dashCd = 900;
    runtime.requireSession().grantInvulnerability(280);
    const dir = this.facingVec();
    const next = slideMove(
      this.layout,
      this.player.x,
      this.player.y,
      this.player.x + dir.x * 54,
      this.player.y + dir.y * 54,
      16,
      this.gateOpen,
    );
    this.player.setPosition(next.x, next.y);
    soundEngine.sfx("dash");
  }

  private slash(): void {
    if (this.attackCd > 0) return;
    this.attackCd = 280;
    this.swingMs = 420;
    soundEngine.sfx("slash");
    const session = runtime.requireSession();
    const dmg = session.derivedStats().cutlassDamage;
    const face = this.facingVec();
    const arcX = this.player.x + face.x * 28;
    const arcY = this.player.y + face.y * 18;
    if (this.slashFx) this.slashFx.destroy();
    this.slashFx = this.add.image(arcX, arcY, "px_slash_arc").setScale(5.4).setDepth(48);
    this.slashFx.setFlipX(this.facing === "left");
    this.slashFx.setRotation(this.facing === "up" ? -1.2 : this.facing === "down" ? 1.2 : 0);
    let hit = false;
    for (const guard of this.guards) {
      if (!slashHitsTarget({ x: this.player.x, y: this.player.y }, face, { x: guard.x, y: guard.y }, 62)) continue;
      guard.hp -= dmg;
      guard.flashMs = 140;
      const kb = computeKnockback({ x: this.player.x, y: this.player.y }, { x: guard.x, y: guard.y }, 26);
      const pushed = slideMove(this.layout, guard.x, guard.y, guard.x + kb.vx, guard.y + kb.vy, 14, this.gateOpen);
      guard.x = pushed.x;
      guard.y = pushed.y;
      this.floatDamage(guard.x, guard.y - 36, dmg);
      this.lastDamage = dmg;
      session.chargeEquippedArts();
      soundEngine.sfx("hit");
      hit = true;
      this.provokeGuard(guard);
    }
    if (hit) this.cameras.main.shake(60, 0.003);
    this.removeDeadGuards();
  }

  /** A marine that was hit hunts the captain and reports the fight. */
  private provokeGuard(guard: Walker): void {
    guard.provoked = true;
    guard.lastSeen = { x: this.player.x, y: this.player.y };
    if (guard.state === "patrol" || guard.state === "return" || guard.state === "search") {
      guard.state = "chase";
    }
    runtime.requireSession().reportCrime("assault", true);
  }

  private removeDeadGuards(): void {
    this.guards = this.guards.filter((guard) => {
      if (guard.hp > 0) return true;
      guard.sprite.destroy();
      guard.alert.destroy();
      guard.cone.destroy();
      this.spawnDrop(guard.x, guard.y, 12);
      return false;
    });
  }

  private fireEcho(): void {
    const session = runtime.requireSession();
    const artId = session.snapshot.echo.sockets[0];
    if (!artId || !session.canFireEcho(artId)) return;
    const effect = session.tryFireEchoArt(artId);
    if (!effect) return;
    soundEngine.sfx(artId === "cinderwake" ? "cinder" : artId === "tidebreaker" ? "tide" : artId === "ash-shadow" ? "shadow" : "tempest");
    const ring = this.add.image(this.player.x, this.player.y, "px_tempest_arc").setScale(3.4).setDepth(47).setAlpha(0.95);
    this.tweens.add({
      targets: ring,
      scale: 5.2,
      alpha: 0,
      duration: effect.durationMs,
      onComplete: () => ring.destroy(),
    });
    if (artId === "ash-shadow") {
      session.grantInvulnerability(effect.durationMs);
      this.player.setAlpha(0.4);
      this.time.delayedCall(effect.durationMs, () => this.player.setAlpha(1));
    }
    for (const guard of this.guards) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y) < effect.radius + 20) {
        guard.hp -= effect.damage;
        guard.flashMs = 140;
        this.floatDamage(guard.x, guard.y - 36, effect.damage);
        this.lastDamage = effect.damage;
        this.provokeGuard(guard);
      }
    }
    this.removeDeadGuards();
  }

  // ---------------------------------------------------------------- marines

  /** Step a marine toward a point; returns true once it is there. */
  private moveGuard(guard: Walker, tx: number, ty: number, speed: number, dt: number): boolean {
    const dx = tx - guard.x;
    const dy = ty - guard.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) return true;
    const step = Math.min(dist, speed * (dt / 1000));
    guard.facing = Math.atan2(dy, dx);
    const moved = slideMove(this.layout, guard.x, guard.y, guard.x + (dx / dist) * step, guard.y + (dy / dist) * step, 12, this.gateOpen);
    guard.x = moved.x;
    guard.y = moved.y;
    return false;
  }

  private updateGuards(dt: number): void {
    const session = runtime.requireSession();
    const heat = this.snap.heat;
    let seen = false;
    for (const guard of this.guards) {
      guard.flashMs = Math.max(0, guard.flashMs - dt);
      guard.stateMs = Math.max(0, guard.stateMs - dt);
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y);
      const toPlayer = Math.atan2(this.player.y - guard.y, this.player.x - guard.x);
      const chasing = guard.state === "chase" || guard.state === "windup" || guard.state === "recover";
      const los = dist < marineNoticeRange(heat) + 200 && lineOfSight(this.layout, guard.x, guard.y, this.player.x, this.player.y);
      guard.sees = marineSees({
        heat,
        dist,
        angleOff: Phaser.Math.Angle.Wrap(toPlayer - guard.facing),
        los,
        chasing,
      });
      // At Heat 0 marines only watch; they hunt once Heat is up or someone hit them.
      const hunts = guard.sees && (heat >= 1 || guard.provoked);
      if (hunts) guard.lastSeen = { x: this.player.x, y: this.player.y };

      if (guard.state === "patrol" || guard.state === "return") {
        if (hunts) {
          guard.state = "notice";
          guard.stateMs = MARINE_NOTICE_MS;
          guard.facing = toPlayer;
        } else if (guard.state === "return") {
          if (this.moveGuard(guard, guard.route.a.x, guard.route.a.y, MARINE_PATROL_SPEED, dt)) {
            guard.state = "patrol";
            guard.toB = true;
          }
        } else if (guard.pauseMs > 0) {
          guard.pauseMs -= dt;
          guard.facing += dt * 0.0016; // looks around at each end of the route
        } else {
          const target = guard.toB ? guard.route.b : guard.route.a;
          if (this.moveGuard(guard, target.x, target.y, MARINE_PATROL_SPEED, dt)) {
            guard.toB = !guard.toB;
            guard.pauseMs = 900;
          }
        }
      } else if (guard.state === "notice") {
        guard.facing = toPlayer;
        if (guard.stateMs <= 0) {
          guard.state = hunts ? "chase" : "search";
          if (guard.state === "search") guard.stateMs = MARINE_SEARCH_MS;
        }
      } else if (guard.state === "chase") {
        if (!hunts) {
          // Lost sight: go to where the captain was last seen and look around.
          guard.state = "search";
          guard.stateMs = MARINE_SEARCH_MS + 2000;
        } else if (dist > MARINE_HIT_RANGE) {
          this.moveGuard(guard, this.player.x, this.player.y, marineChaseSpeed(), dt);
        } else {
          guard.state = "windup";
          guard.stateMs = MARINE_WINDUP_MS;
        }
      } else if (guard.state === "windup") {
        guard.sprite.setTint(0xff6b6b);
        if (guard.stateMs <= 0) {
          guard.sprite.clearTint();
          if (dist < MARINE_STRIKE_RANGE && this.dashMs <= 0) {
            this.hurtPlayer(1);
          }
          guard.state = "recover";
          guard.stateMs = MARINE_RECOVER_MS;
        }
      } else if (guard.state === "recover") {
        if (guard.stateMs <= 0) {
          guard.state = hunts ? "chase" : "search";
          if (guard.state === "search") guard.stateMs = MARINE_SEARCH_MS;
        }
      } else if (guard.state === "search") {
        if (hunts) {
          guard.state = "chase";
        } else {
          const there = this.moveGuard(guard, guard.lastSeen.x, guard.lastSeen.y, MARINE_PATROL_SPEED * 1.3, dt);
          if (there) guard.facing += dt * 0.004;
          if (guard.stateMs <= 0) {
            guard.state = "return";
            guard.provoked = false;
          }
        }
      }

      if (guard.state === "notice" || guard.state === "chase" || guard.state === "windup" || guard.state === "recover") seen = true;
      this.drawGuard(guard, heat);
    }
    session.noteHeatSight(seen);
  }

  private drawGuard(guard: Walker, heat: number): void {
    const view = this.cameras.main.worldView;
    const onScreen = guard.x > view.x - 260 && guard.x < view.right + 260 && guard.y > view.y - 260 && guard.y < view.bottom + 260;
    guard.sprite.setPosition(guard.x, guard.y);
    guard.sprite.setTexture(guard.state === "chase" || guard.state === "windup" ? "px_marine_1" : "px_marine_0");
    guard.sprite.setFlipX(Math.cos(guard.facing) < 0);
    if (guard.flashMs > 0) guard.sprite.setTint(0xffffff);
    else if (guard.state !== "windup") guard.sprite.clearTint();
    const showAlert = guard.state === "notice" || guard.state === "chase" || guard.state === "windup";
    guard.alert.setVisible(showAlert);
    guard.alert.setPosition(guard.x, guard.y - 46);
    guard.cone.clear();
    if (!onScreen) return;
    const hunting = guard.state === "chase" || guard.state === "windup" || guard.state === "notice";
    const color = hunting ? 0xf24452 : guard.state === "search" ? 0xf59e0b : 0xf2d179;
    guard.cone.fillStyle(color, heat >= 1 || hunting ? 0.16 : 0.09);
    guard.cone.slice(
      guard.x,
      guard.y,
      marineNoticeRange(heat),
      guard.facing - MARINE_VIEW_HALF_ANGLE,
      guard.facing + MARINE_VIEW_HALF_ANGLE,
      false,
    );
    guard.cone.fillPath();
  }

  /** Does any marine see this spot right now? Decides whether a theft was witnessed. */
  private anyGuardSees(x: number, y: number): boolean {
    const heat = this.snap.heat;
    return this.guards.some((guard) => {
      const dist = Phaser.Math.Distance.Between(x, y, guard.x, guard.y);
      if (dist > marineNoticeRange(heat) + 40) return false;
      const angleOff = Phaser.Math.Angle.Wrap(Math.atan2(y - guard.y, x - guard.x) - guard.facing);
      const los = lineOfSight(this.layout, guard.x, guard.y, x, y);
      return marineSees({ heat, dist, angleOff, los, chasing: guard.state === "chase" });
    });
  }

  private hurtPlayer(amount: number): void {
    const session = runtime.requireSession();
    if (!session.damagePlayer(amount, "down")) return;
    soundEngine.sfx("hit");
    this.player.setTint(0xffffff);
    this.time.delayedCall(90, () => this.player.clearTint());
    this.cameras.main.shake(110, 0.008);
  }

  private checkDefeat(): void {
    if (this.defeated) return;
    if (runtime.requireSession().snapshot.player.hearts > 0) return;
    this.defeated = true;
    runtime.defeatKind = "island";
    runtime.overlay = "defeat";
  }

  private spawnDrop(x: number, y: number, gold: number): void {
    const sprite = this.add.image(x, y, "px_gold_drop").setScale(2.6).setDepth(34);
    this.drops.push({ sprite, x, y, gold });
  }

  private updateDrops(): void {
    const session = runtime.requireSession();
    this.drops = this.drops.filter((drop) => {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, drop.x, drop.y) > 38) return true;
      session.addGold(drop.gold);
      this.showPopup(`+${drop.gold}g`, 900);
      soundEngine.sfx("coin");
      drop.sprite.destroy();
      return false;
    });
  }

  private showPopup(text: string, ms: number): void {
    this.lootPopup = text;
    this.lootPopupMs = ms;
  }

  /** Walk over Wake Sigils and the favour item to pick them up. */
  private updatePickups(): void {
    const session = runtime.requireSession();
    const near = (x: number, y: number) => Phaser.Math.Distance.Between(this.player.x, this.player.y, x, y) < PICKUP_RANGE;
    for (const sigil of this.layout.sigils) {
      const sprite = this.sigilSprites.get(sigil.source);
      if (!sprite || !near(sigil.x, sigil.y)) continue;
      // Taking the garrison's sigil under a marine's nose is a major crime.
      if (sigil.source === "garrison") session.reportCrime("major", this.anyGuardSees(this.player.x, this.player.y));
      session.collectSigil(this.islandId, sigil.source);
      sprite.destroy();
      this.sigilSprites.delete(sigil.source);
      this.dropGlow(sigil.source);
      this.announceSigil();
    }
    if (this.itemSprite && near(this.layout.favourItem.x, this.layout.favourItem.y)) {
      session.markFavourItemFound(this.islandId);
      this.itemSprite.destroy();
      this.itemSprite = null;
      this.dropGlow("item");
      soundEngine.sfx("bottle");
      this.showPopup(`FOUND: ${this.layout.favour.itemName.toUpperCase()}`, 1600);
    }
  }

  private announceSigil(): void {
    this.snap = runtime.requireSession().snapshot;
    const state = bossGateState(this.snap, this.islandId);
    soundEngine.sfx("chest");
    this.showPopup(state.open ? "THE BOSS GATE IS OPEN" : `WAKE SIGIL ${state.sigils}/${state.need}`, 1800);
  }

  private updateGate(): void {
    const open = bossGateState(this.snap, this.islandId).open;
    if (open !== this.gateOpen) {
      this.gateOpen = open;
      this.refreshGateArt();
    }
  }

  /** Once through the gate, the boss's guard steps out to stop the captain. */
  private updateAmbush(): void {
    if (this.ambushDone || !this.gateOpen) return;
    const island = getIsland(this.islandId);
    if (this.snap.bosses[island.bossId]?.defeated) return;
    const c = this.layout.compound;
    if (!rectContains({ x: c.x, y: c.y, w: c.w, h: c.h - 48 }, this.player.x, this.player.y)) return;
    this.ambushDone = true;
    const hp = marineHitPoints(island.tier, this.snap.heat);
    for (const at of this.layout.ambush) {
      const guard = this.addGuard(at, { a: at, b: at }, hp, true);
      guard.provoked = true;
      guard.state = "notice";
      guard.stateMs = MARINE_NOTICE_MS;
      guard.lastSeen = { x: this.player.x, y: this.player.y };
    }
    this.showPopup(`${getBoss(island.bossId).name.toUpperCase()}'S GUARD!`, 1600);
  }

  private addGuard(at: { x: number; y: number }, route: Walker["route"], hp: number, posted: boolean): Walker {
    const sprite = this.add.image(at.x, at.y, "px_marine_0").setScale(4.2).setDepth(36);
    const alert = this.add.image(at.x, at.y - 46, "px_alert_mark").setScale(2.4).setDepth(46).setVisible(false);
    const cone = this.add.graphics().setDepth(17);
    const guard: Walker = {
      sprite,
      alert,
      cone,
      x: at.x,
      y: at.y,
      hp,
      maxHp: hp,
      route,
      toB: true,
      facing: Math.atan2(route.b.y - route.a.y, route.b.x - route.a.x),
      state: "patrol",
      stateMs: 0,
      pauseMs: 0,
      flashMs: 0,
      provoked: false,
      posted,
      lastSeen: { x: at.x, y: at.y },
      sees: false,
    };
    this.guards.push(guard);
    return guard;
  }

  /**
   * Garrison and gate posts are always manned. Each level of Heat sends more marines
   * out to the roads and wilds; when Heat falls, idle ones out of sight go back.
   */
  private syncHeatSpawns(force = false): void {
    const island = getIsland(this.islandId);
    const heat = this.snap.heat;
    const want = islandMarineCount(island.tier, heat);
    const posts = this.layout.guardPosts;
    const postedCount = Math.min(posts.filter((p) => p.garrison).length, 2 + island.tier);
    const hp = marineHitPoints(island.tier, heat);
    if (force) {
      posts
        .filter((p) => p.garrison)
        .slice(0, postedCount)
        .forEach((p) => this.addGuard(p.a, p, hp, true));
    }
    const patrolPosts = posts.filter((p) => !p.garrison);
    const roaming = this.guards.filter((g) => !g.posted);
    const view = this.cameras.main.worldView;
    const offscreen = (x: number, y: number) => !Phaser.Geom.Rectangle.Contains(view, x, y);
    const wantRoaming = Math.max(0, Math.min(patrolPosts.length, want - postedCount));
    if (roaming.length < wantRoaming) {
      const post = patrolPosts[roaming.length % patrolPosts.length]!;
      // New marines march out of the garrison if the captain could see them appear on their beat.
      const onBeat = force || offscreen(post.a.x, post.a.y);
      const guard = this.addGuard(onBeat ? post.a : this.layout.reinforceFrom, post, hp, false);
      if (!onBeat) guard.state = "return";
    } else if (roaming.length > wantRoaming) {
      const leaving = roaming.find((g) => (g.state === "patrol" || g.state === "return") && offscreen(g.x, g.y));
      if (leaving) {
        leaving.sprite.destroy();
        leaving.alert.destroy();
        leaving.cone.destroy();
        this.guards = this.guards.filter((g) => g !== leaving);
      }
    }
  }

  private updateHazards(): void {
    for (const hz of this.layout.hazards) {
      if (hz.kind === "mud") continue;
      if (rectContains(hz, this.player.x, this.player.y) && this.dashMs <= 0) {
        this.hurtPlayer(1);
      }
    }
  }

  // ---------------------------------------------------------------- talking and doors

  private near(at: { x: number; y: number }, range: number): boolean {
    return Phaser.Math.Distance.Between(this.player.x, this.player.y, at.x, at.y) < range;
  }

  private updatePrompt(): void {
    this.prompt = null;
    const layout = this.layout;
    const pierMidY = layout.pier.y + layout.pier.h / 2;
    if (isOnPier(layout, this.player.x, this.player.y) || (this.player.x < 360 && Math.abs(this.player.y - pierMidY) < 60)) {
      this.prompt = "SET SAIL";
      return;
    }
    const bossDefeated = this.snap.bosses[getIsland(this.islandId).bossId]?.defeated ?? false;
    if (this.near(layout.bossDoor, 80)) {
      this.prompt = bossDefeated ? "CLAIMED GATE" : "ENTER BOSS";
      return;
    }
    if (!this.gateOpen && this.near({ x: layout.bossGate.x, y: layout.bossGate.y + 40 }, 90)) {
      this.prompt = "READ THE GATE";
      return;
    }
    if (this.near(layout.ferry, 70)) {
      this.prompt = "FERRY TO PIER";
      return;
    }
    for (const npc of this.npcs) {
      if (this.near(npc, 70)) {
        this.prompt = `TALK: ${npc.name.toUpperCase()}`;
        return;
      }
    }
    for (const crate of this.crates) {
      if (crate.active && this.near(crate, 46)) {
        this.prompt = "OPEN LOOT";
        return;
      }
    }
  }

  private interact(): void {
    if (this.prompt?.includes("SET SAIL")) {
      this.setSail();
      return;
    }
    if (this.prompt === "ENTER BOSS") {
      this.enterBoss();
      return;
    }
    if (this.prompt === "READ THE GATE") {
      this.readGate();
      return;
    }
    if (this.prompt === "FERRY TO PIER") {
      this.player.setPosition(this.layout.spawn.x, this.layout.spawn.y);
      this.footVx = 0;
      this.footVy = 0;
      soundEngine.sfx("dash");
      return;
    }
    const npc = this.npcs.find((entry) => this.near(entry, 70));
    if (npc) {
      this.talk(npc);
      return;
    }
    const session = runtime.requireSession();
    this.crates = this.crates.filter((crate) => {
      if (!crate.active) return false;
      if (!this.near(crate, 46)) return true;
      // Looting is only a crime if a marine sees it.
      session.reportCrime("major", this.anyGuardSees(crate.x, crate.y));
      this.spawnDrop(crate.x, crate.y - 8, 24);
      if (Math.random() < 0.35) session.healHearts(1);
      soundEngine.sfx("chest");
      crate.destroy();
      this.updateDrops();
      return false;
    });
  }

  private loreDialogue(speaker: string, text: string, id = `lore-${speaker}`): void {
    runtime.dialogue = {
      choiceId: id,
      speaker: speaker.toUpperCase(),
      role: getIsland(this.islandId).name.toUpperCase(),
      text,
      portraitKey: "px_portrait_barkeep",
      optionA: { id: "close", title: "CLOSE", meta: "" },
      optionB: { id: "close", title: "CLOSE", meta: "" },
      loreOnly: true,
    };
    runtime.overlay = "dialogue";
    soundEngine.sfx("bottle");
  }

  private readGate(): void {
    const state = bossGateState(this.snap, this.islandId);
    const boss = getBoss(getIsland(this.islandId).bossId);
    const text =
      state.blockedBy === "claims"
        ? `The Admiral's citadel stays sealed until three Armada bosses have fallen. ${state.claims} of 3 so far.`
        : `${boss.name}'s gate answers only to three Wake Sigils. ${state.sigils} of 3 found. Help an islander, search the wilds, and look inside the garrison.`;
    this.loreDialogue("Boss Gate", text, "lore-gate");
  }

  private talk(npc: IslandNpc | undefined = this.npcs[0]): void {
    if (!npc) return;
    const island = getIsland(this.islandId);
    const session = runtime.requireSession();
    if (npc.kind === "favour") {
      this.talkFavour(npc);
      return;
    }
    const choice = island.choices[0];
    const resolved = choice ? this.snap.choices.some((record) => record.choiceId === choice.id) : true;
    if (npc.kind === "lead" && choice && !resolved) {
      const a = choice.options[0];
      const b = choice.options[1] ?? choice.options[0];
      const c = choice.options[2];
      if (!a || !b) return;
      const meta = (o: { heatDelta: number; goldDelta: number }) =>
        `${o.heatDelta >= 0 ? "+" : ""}${o.heatDelta} Heat · ${o.goldDelta >= 0 ? "+" : ""}${o.goldDelta}g`;
      runtime.dialogue = {
        choiceId: choice.id,
        speaker: choice.npcName.toUpperCase(),
        role: island.name.toUpperCase(),
        text: choice.prompt,
        portraitKey: "px_portrait_barkeep",
        optionA: { id: a.id, title: a.label.toUpperCase(), meta: meta(a) },
        optionB: { id: b.id, title: b.label.toUpperCase(), meta: meta(b) },
        ...(c ? { optionC: { id: c.id, title: c.label.toUpperCase(), meta: meta(c) } } : {}),
      };
      runtime.overlay = "dialogue";
      if (island.rumors[0]) {
        session.collectRumorSafe(island.rumors[0].id);
      }
      return;
    }
    if (npc.kind === "lead" && this.snap.heat > 0) {
      // Once their choice is settled, the lead NPC knows a clerk who can lose your file.
      const cost = heatBribeCost(this.snap.heat);
      runtime.dialogue = {
        choiceId: "bribe",
        speaker: npc.name.toUpperCase(),
        role: island.name.toUpperCase(),
        text: `The Armada clerk here takes coin to misplace a report. ${cost}g and your Heat drops a level.`,
        portraitKey: "px_portrait_barkeep",
        optionA: { id: "pay", title: `PAY ${cost}G`, meta: this.snap.gold >= cost ? "-1 Heat" : "Not enough gold" },
        optionB: { id: "close", title: "NOT NOW", meta: "" },
      };
      runtime.overlay = "dialogue";
      return;
    }
    if (island.rumors[0]) {
      session.collectRumorSafe(island.rumors[0].id);
    }
    this.loreDialogue(npc.name, npc.rumor ?? island.rumors[0]?.text ?? "The harbor keeps its own counsel.");
  }

  private talkFavour(npc: IslandNpc): void {
    const session = runtime.requireSession();
    const progress = islandProgress(this.snap, this.islandId);
    const f = this.layout.favour;
    if (progress.favourDone) {
      this.loreDialogue(npc.name, "Good luck at the gate, captain.");
    } else if (progress.itemFound) {
      session.completeFavour(this.islandId);
      this.loreDialogue(npc.name, f.thanks);
      this.announceSigil();
    } else {
      this.loreDialogue(npc.name, f.ask);
    }
  }

  private choose(optionId: string): void {
    const dialogue = runtime.dialogue;
    if (!dialogue) return;
    const session = runtime.requireSession();
    if (dialogue.choiceId === "bribe") {
      if (optionId === "pay" && session.payOffHeat()) soundEngine.sfx("coin");
    } else {
      try {
        session.resolveChoice(dialogue.choiceId, optionId);
        soundEngine.sfx("coin");
      } catch {
        // Choice may already be resolved or gold-gated.
      }
    }
    runtime.overlay = "none";
    runtime.dialogue = null;
  }

  private enterBoss(): void {
    const island = getIsland(this.islandId);
    runtime.pendingBoss = island.bossId;
    runtime.pendingIsland = island.id;
    this.scene.start("boss");
  }

  private setSail(): void {
    const session = runtime.requireSession();
    const island = getIsland(this.islandId);
    session.undockToSea({ x: island.position.x, y: island.position.y + island.dockingRadius + 30 }, 1.4);
    void session.autosave();
    this.scene.start("sea");
  }

  private retryDefeat(): void {
    runtime.requireSession().retryAfterDefeat();
    runtime.overlay = "none";
    this.scene.restart();
  }

  // ---------------------------------------------------------------- HUD and debug

  private renderHud(): void {
    const session = runtime.requireSession();
    const snap = this.snap;
    const island = getIsland(this.islandId);
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    const gate = bossGateState(snap, this.islandId);
    const bossDefeated = snap.bosses[island.bossId]?.defeated ?? false;
    const progress = bossDefeated ? "CLAIMED" : gate.open ? "GATE OPEN" : `SIGILS ${gate.sigils}/${gate.need}`;
    this.hud.render({
      mode: "island",
      locationLabel: `${island.name.toUpperCase()} · ${progress}`,
      hideTouch: runtime.overlay !== "none",
      interactPrompt: runtime.overlay === "none" ? this.prompt : null,
      windglass: session.windglass(),
      echoCharge: def && artId ? echoChargeRatio(artId, snap.echo.charge[artId] ?? 0, def.maxCharge) : 0,
      echoName: runtime.activeEchoName(),
      echoColor: runtime.activeEchoColor(),
      gold: snap.gold,
      hearts: snap.player.hearts,
      maxHearts: snap.player.maxHearts,
      heat: snap.heat,
      heatPhase: session.heatPhase(),
      dashReady: this.dashCd <= 0,
      echoCooldown: def && artId ? echoCooldownRatio(artId, snap.echo.cooldownRemainingMs[artId] ?? 0, def.cooldownMs) : 0,
      joystick: this.controls.visual(),
      showSwap: socketsShowSwap(),
    });
    if (this.lootPopup) {
      if (!this.lootText) {
        this.lootText = this.add
          .text(this.player.x, this.player.y - 58, this.lootPopup, {
            fontFamily: PX_FONT,
            fontSize: FONT.button,
            fontStyle: "bold",
            color: "#fde047",
            stroke: "#09101a",
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(72);
      } else {
        this.lootText.setText(this.lootPopup);
        this.lootText.setPosition(this.player.x, this.player.y - 58);
        this.lootText.setVisible(true);
      }
    } else if (this.lootText) {
      this.lootText.setVisible(false);
    }
  }

  private floatDamage(x: number, y: number, damage: number): void {
    const text = this.add
      .text(x, y, `-${damage}`, {
        fontFamily: PX_FONT,
        fontSize: FONT.button,
        fontStyle: "bold",
        color: "#ffe08a",
        stroke: "#09101a",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(70);
    this.tweens.add({
      targets: text,
      y: y - 34,
      alpha: 0,
      duration: 720,
      onComplete: () => text.destroy(),
    });
  }

  private inspect() {
    const layout = this.layout;
    const session = runtime.requireSession();
    const snap = this.snap;
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    const gate = bossGateState(snap, this.islandId);
    return {
      player: { x: this.player.x, y: this.player.y },
      ship: { x: this.ship.x, y: this.ship.y },
      joystick: this.controls.visual(),
      colliders: layout.colliders,
      water: [layout.water],
      interactTarget: this.prompt,
      camera: { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY },
      hudTop: this.hud.hudTop(),
      chestsRemaining: this.crates.filter((crate) => crate.active).length,
      guardsAlive: this.guards.length,
      bossHp: 0,
      bossPhase: 0,
      bossDefeated: false,
      dashReady: this.dashCd <= 0,
      patrolCount: 0,
      patrolHp: 0,
      ui: [...HUD_UI],
      swingActive: this.swingMs > 0,
      lastDamage: this.lastDamage,
      lootPopup: this.lootPopup,
      marinesChasing: this.guards.filter((g) => g.state === "chase" || g.state === "windup" || g.state === "notice" || g.state === "recover").length,
      echoCooldown: def && artId ? echoCooldownRatio(artId, snap.echo.cooldownRemainingMs[artId] ?? 0, def.cooldownMs) : 0,
      map: { width: layout.mapWidth, height: layout.mapHeight },
      points: {
        spawn: layout.spawn,
        npc: layout.npc,
        bossDoor: layout.bossDoor,
        road: { x: layout.paths[0]!.x + 40, y: layout.paths[0]!.y + layout.paths[0]!.h / 2 },
        pier: { x: 250, y: layout.pier.y + layout.pier.h / 2 },
        // On the path just outside the garrison gate, where marines come from.
        garrison: { x: layout.reinforceFrom.x - 210, y: layout.reinforceFrom.y },
      },
      sigils: gate.sigils,
      gateOpen: gate.open,
      heatPhase: session.heatPhase(),
      ...runtime.sessionFields(),
    };
  }

  private bindDebug(): void {
    runtime.debugActions = {
      talk: () => {
        const npc = this.npcs[0];
        if (!npc) return;
        this.player.setPosition(npc.x, npc.y - 20);
        this.talk(npc);
      },
      choose: (optionId) => this.choose(optionId),
      openLog: () => {
        runtime.overlay = "log";
      },
      openBuild: () => {
        runtime.overlay = "build";
      },
      closeOverlay: () => {
        runtime.overlay = "none";
      },
      enterBoss: () => this.enterBoss(),
      setSail: () => this.setSail(),
      attack: () => {
        this.queuedAttack = true;
      },
      dash: () => {
        this.queuedDash = true;
      },
      fireEcho: () => {
        this.queuedEcho = true;
      },
      shipwreck: () => {
        runtime.requireSession().forceShipwreck();
        runtime.defeatKind = "sea";
        runtime.overlay = "defeat";
      },
      grantGold: (amount) => runtime.requireSession().addGold(amount),
      healFull: () => runtime.requireSession().healFull(),
      grantInvulnerability: (durationMs) => runtime.requireSession().grantInvulnerability(durationMs),
      setHeat: (heat) => runtime.requireSession().setHeat(heat),
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      placeAt: (x, y) => this.player.setPosition(x, y),
      placeNearGuard: () => {
        // Bring a marine to the captain instead of the captain to a post, which on the big
        // islands can sit behind a fence. The marine holds still there for a few seconds.
        const guard = this.guards[0];
        if (!guard) return;
        const spot = { x: this.player.x + 36, y: this.player.y };
        guard.x = spot.x;
        guard.y = spot.y;
        guard.route = { a: { ...spot }, b: { ...spot } };
        guard.state = "patrol";
        guard.pauseMs = 4000;
        guard.facing = Math.PI;
        this.facing = "right";
      },
      grantSigils: () => {
        const session = runtime.requireSession();
        for (const source of ["favour", "garrison", "hidden"] as const) session.collectSigil(this.islandId, source);
        for (const [key, sprite] of this.sigilSprites) {
          sprite.destroy();
          this.dropGlow(key);
        }
        this.sigilSprites.clear();
      },
      retryDefeat: () => this.retryDefeat(),
      downPlayer: () => {
        const session = runtime.requireSession();
        session.clearInvulnerability();
        session.damagePlayer(99, "down");
        this.checkDefeat();
      },
      unlockEcho: (artId) => {
        const session = runtime.requireSession();
        session.unlockEcho(artId);
        session.fillEchoCharge(artId);
      },
      forceChoice: (choiceId, optionId) => {
        try {
          runtime.requireSession().resolveChoice(choiceId, optionId);
        } catch {
          // Choice may already be recorded.
        }
      },
      returnToTitle: () => {
        runtime.overlay = "none";
        runtime.continueSummary = runtime.requireSession().continueSummary();
        this.scene.start("title");
      },
      newVoyage: () => {
        runtime.startNewVoyage();
        this.scene.start("sea");
      },
    };
  }
}
