import Phaser from "phaser";
import { getBoss, getIsland } from "../core/worldData";
import type { IslandId } from "../core/types";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { LiveHud, echoChargeRatio } from "../ui/liveHud";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";

interface Walker {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  hp: number;
  homeX: number;
  homeY: number;
}

interface IslandNpc {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  choiceId: string | null;
  rumorId: string | null;
  name: string;
}

export class IslandScene extends Phaser.Scene {
  private islandId: IslandId = "lantern-quay";
  private controls!: GameControls;
  private hud!: LiveHud;
  private overlays!: OverlayLayer;
  private player!: Phaser.GameObjects.Image;
  private facing = 1;
  private attackCd = 0;
  private dashMs = 0;
  private dashCd = 0;
  private npcs: IslandNpc[] = [];
  private guards: Walker[] = [];
  private crates: Phaser.GameObjects.Image[] = [];
  private lava: Array<{ x: number; y: number; w: number; h: number }> = [];
  private prompt: string | null = null;
  private queuedAttack = false;
  private queuedDash = false;
  private queuedEcho = false;
  private queuedTalk = false;

  constructor() {
    super("island");
  }

  create(): void {
    this.islandId = runtime.pendingIsland ?? "lantern-quay";
    runtime.sceneKey = "island";
    runtime.overlay = "none";
    const session = runtime.requireSession();
    session.setMode("foot");
    soundEngine.playMusic("island");
    this.cameras.main.setBackgroundColor("#1d89ab");
    this.buildMap();
    this.player = this.add.image(220, 430, "tiny_dungeon", 112).setScale(3.4).setDepth(40);
    this.controls = new GameControls(this);
    this.hud = new LiveHud(this);
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();
    session.on("player:salvaged", (result) => {
      runtime.lastSalvageFee = result.repairFee;
      runtime.lastSalvageDock = result.dockId;
      runtime.overlay = "defeat";
    });
  }

  update(_time: number, delta: number): void {
    const session = runtime.requireSession();
    const dt = Math.min(32, delta);
    session.tick(dt);
    this.controls.hideTouch = runtime.overlay !== "none";
    const input = this.controls.poll();
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.dashMs = Math.max(0, this.dashMs - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);

    if (runtime.overlay === "none") {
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
    this.updateHazards();
    this.updatePrompt();
    this.renderHud();
    this.overlays.refresh();

  }

  private buildMap(): void {
    const island = getIsland(this.islandId);
    const T = 48;
    for (let r = 0; r < 15; r += 1) {
      for (let c = 0; c < 27; c += 1) {
        if (c < 4) {
          this.place("tiny_battle", 37, c, r, 1);
        } else if (c < 7) {
          this.place("tiny_town", 25, c, r, 2);
        } else if (island.biome === "bell-market" && c >= 8 && c <= 23 && r >= 2 && r <= 10) {
          this.place("tiny_town", 109, c, r, 3);
        } else if (island.biome === "cinder-volcanic") {
          this.place("tiny_dungeon", (c + r) % 3 === 0 ? 12 : 8, c, r, 2);
        } else if (island.biome === "glass-reef") {
          this.place("tiny_battle", (c + r) % 2 === 0 ? 20 : 18, c, r, 2);
        } else if (island.biome === "mire-mangrove") {
          this.place("tiny_town", (c * 3 + r) % 5 === 0 ? 2 : 1, c, r, 2);
        } else if (island.biome === "iron-citadel") {
          this.place("tiny_dungeon", (c + r) % 4 === 0 ? 4 : 1, c, r, 2);
        } else {
          this.place("tiny_town", (c * 5 + r * 7) % 8 === 0 ? 1 : 0, c, r, 2);
        }
      }
    }

    const pier = this.add.graphics().setDepth(12);
    pier.fillStyle(0x362010, 1);
    pier.fillRect(114, 336, 198, 66);
    pier.fillStyle(island.biome === "cinder-volcanic" ? 0x635b6b : 0x9e6738, 1);
    pier.fillRect(118, 340, 190, 58);
    this.add.image(146, 454, "px_player_sloop").setScale(2.7).setRotation(1.57).setDepth(22);

    this.buildHouse(9, 1, true);
    this.buildHouse(15, 1, island.biome !== "iron-citadel");
    if (island.biome === "bell-market") {
      this.buildHouse(20, 1, true);
      for (const x of [470, 625, 815, 975]) {
        this.add.image(x, 322, "px_market_stall").setScale(3).setDepth(26);
      }
    }
    if (island.biome === "glass-reef") {
      this.add.image(900, 220, "px_shrine_pedestal").setScale(2.6).setDepth(26);
      this.add.image(760, 280, "px_coral").setScale(2.4).setDepth(24);
      this.add.image(1040, 300, "px_coral").setScale(2.2).setDepth(24);
    }
    if (island.biome === "mire-mangrove") {
      this.add.image(820, 200, "px_mangrove").setScale(2.4).setDepth(24);
      this.add.image(980, 260, "px_swamp_lantern").setScale(2.4).setDepth(24);
      this.add.image(700, 300, "px_swamp_lantern").setScale(2.2).setDepth(24);
    }
    if (island.biome === "iron-citadel") {
      this.add.image(500, 160, "px_armada_banner").setScale(2.6).setDepth(24);
      this.add.image(900, 160, "px_armada_banner").setScale(2.6).setDepth(24);
      this.add.image(1100, 220, "px_iron_wall").setScale(3).setDepth(24);
      this.add.image(1080, 360, "px_cannon_fort").setScale(2.6).setDepth(24);
    }
    if (island.biome === "cinder-volcanic") {
      this.lava = [
        { x: 540, y: 180, w: 28, h: 180 },
        { x: 700, y: 420, w: 220, h: 24 },
      ];
      for (const pool of this.lava) {
        this.add.image(pool.x + pool.w / 2, pool.y + pool.h / 2, "px_lava_pool").setScale(3).setDepth(18);
      }
    }
    if (island.biome === "lantern-harbor") {
      this.add.image(980, 180, "px_lighthouse_small").setScale(2.2).setDepth(24);
      this.add.image(1080, 240, "px_palm_tree").setScale(2.6).setDepth(24);
    }

    const choice = island.choices[0];
    this.npcs.push({
      sprite: this.add.image(11 * T, 6.4 * T, "tiny_dungeon", 86).setScale(3.4).setDepth(35),
      x: 11 * T,
      y: 6.4 * T,
      choiceId: choice?.id ?? null,
      rumorId: island.rumors[0]?.id ?? null,
      name: choice?.npcName ?? "Harbor Voice",
    });
    this.add.image(11 * T + 6, 5.2 * T, "px_bottle_bubble").setScale(2.2).setDepth(45);

    const chest = this.add.image(20 * T, 8 * T, "tiny_dungeon", 89).setScale(3).setDepth(26);
    this.crates.push(chest);
    const crate = this.add.image(18 * T, 10 * T, "px_crate").setScale(2.6).setDepth(26);
    this.crates.push(crate);

    const heat = runtime.requireSession().snapshot.heat;
    const guardCount = island.tier + heat;
    for (let i = 0; i < guardCount; i += 1) {
      const x = 860 + i * 70;
      const y = 300 + (i % 2) * 50;
      const sprite = this.add.image(x, y, "tiny_dungeon", 96).setScale(3.4).setDepth(36);
      this.guards.push({ sprite, x, y, hp: 28 + island.tier * 8, homeX: x, homeY: y });
    }

    const boss = getBoss(island.bossId);
    this.add.image(1148, 128, "px_iron_wall").setScale(3.4).setDepth(20);
    this.add.image(1184, 128, "px_iron_wall").setScale(3.4).setDepth(20);
    this.add.image(1166, 168, "tiny_dungeon", 57).setScale(3.2).setDepth(21);
    this.add
      .text(1165, 70, runtime.requireSession().snapshot.bosses[boss.id].defeated ? "CLAIMED" : "BOSS GATE", {
        fontFamily: "Courier New, monospace",
        fontSize: "12px",
        color: "#fae18c",
      })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private place(sheet: string, frame: number, col: number, row: number, depth: number): void {
    const T = 48;
    this.add.image(col * T + T / 2, row * T + T / 2, sheet, frame).setScale(3).setDepth(depth);
  }

  private buildHouse(startCol: number, startRow: number, redRoof: boolean): void {
    const rTop = redRoof ? [52, 53, 53, 54] : [48, 49, 49, 50];
    const rBot = redRoof ? [64, 65, 65, 66] : [60, 61, 61, 62];
    const wall = redRoof ? [72, 73, 73, 75] : [76, 77, 77, 79];
    const door = redRoof ? [84, 85, 84, 84] : [88, 89, 88, 88];
    for (let i = 0; i < 4; i += 1) {
      this.place("tiny_town", rTop[i] ?? 52, startCol + i, startRow, 25);
      this.place("tiny_town", rBot[i] ?? 64, startCol + i, startRow + 1, 25);
      this.place("tiny_town", wall[i] ?? 72, startCol + i, startRow + 2, 24);
      this.place("tiny_town", door[i] ?? 84, startCol + i, startRow + 3, 24);
    }
  }

  private walk(axisX: number, axisY: number, dt: number): void {
    const speed = (this.dashMs > 0 ? 4.4 : 2.4) * (dt / 16);
    let nx = this.player.x + axisX * speed * 18;
    let ny = this.player.y + axisY * speed * 18;
    nx = Phaser.Math.Clamp(nx, 200, 1220);
    ny = Phaser.Math.Clamp(ny, 90, 680);
    if (nx < 200) nx = 200;
    this.player.setPosition(nx, ny);
    if (axisX !== 0) this.facing = axisX > 0 ? 1 : -1;
    this.player.setFlipX(this.facing < 0);
  }

  private tryDash(): void {
    if (this.dashCd > 0) return;
    this.dashMs = 220;
    this.dashCd = 900;
    runtime.requireSession().grantInvulnerability(280);
    soundEngine.sfx("dash");
  }

  private slash(): void {
    if (this.attackCd > 0) return;
    this.attackCd = 280;
    soundEngine.sfx("slash");
    const session = runtime.requireSession();
    const dmg = session.derivedStats().cutlassDamage;
    for (const guard of this.guards) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y) < 54) {
        guard.hp -= dmg;
        session.chargeEquippedArts();
        soundEngine.sfx("hit");
      }
    }
    this.guards = this.guards.filter((guard) => {
      if (guard.hp > 0) return true;
      guard.sprite.destroy();
      session.addGold(12);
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
    if (artId === "ash-shadow") {
      session.grantInvulnerability(effect.durationMs);
      this.player.setAlpha(0.4);
      this.time.delayedCall(effect.durationMs, () => this.player.setAlpha(1));
    }
    for (const guard of this.guards) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y) < effect.radius + 20) {
        guard.hp -= effect.damage;
      }
    }
  }

  private updateGuards(dt: number): void {
    const session = runtime.requireSession();
    const heat = session.snapshot.heat;
    for (const guard of this.guards) {
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, guard.x, guard.y);
      const aggro = heat >= 1 || dist < 90;
      if (aggro && dist > 28) {
        const ang = Math.atan2(this.player.y - guard.y, this.player.x - guard.x);
        guard.x += Math.cos(ang) * 1.3 * (dt / 16);
        guard.y += Math.sin(ang) * 1.3 * (dt / 16);
      } else if (!aggro) {
        guard.x += Math.sin(this.time.now / 700 + guard.homeX) * 0.3;
      }
      guard.sprite.setPosition(guard.x, guard.y);
      if (dist < 30 && this.dashMs <= 0) {
        if (session.damagePlayer(1)) soundEngine.sfx("hit");
      }
    }
  }

  private updateHazards(): void {
    for (const pool of this.lava) {
      if (
        this.player.x > pool.x &&
        this.player.x < pool.x + pool.w &&
        this.player.y > pool.y &&
        this.player.y < pool.y + pool.h
      ) {
        runtime.requireSession().damagePlayer(1);
      }
    }
  }

  private updatePrompt(): void {
    this.prompt = null;
    if (this.player.x < 280 && this.player.y > 340) {
      this.prompt = "[E] SET SAIL";
      return;
    }
    if (this.player.x > 1100 && this.player.y < 220) {
      const boss = getBoss(getIsland(this.islandId).bossId);
      this.prompt = runtime.requireSession().snapshot.bosses[boss.id].defeated
        ? "[E] CLAIMED GATE"
        : "[E] ENTER BOSS";
      return;
    }
    for (const npc of this.npcs) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y) < 70) {
        this.prompt = `[E] TALK: ${npc.name.toUpperCase()}`;
        return;
      }
    }
    for (const crate of this.crates) {
      if (crate.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y) < 46) {
        this.prompt = "[E] OPEN LOOT";
        return;
      }
    }
  }

  private interact(): void {
    if (this.prompt?.includes("SET SAIL")) {
      this.setSail();
      return;
    }
    if (this.prompt?.includes("ENTER BOSS")) {
      this.enterBoss();
      return;
    }
    for (const npc of this.npcs) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y) < 70) {
        this.talk();
        return;
      }
    }
    const session = runtime.requireSession();
    this.crates = this.crates.filter((crate) => {
      if (!crate.active) return false;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y) < 46) {
        session.addGold(24);
        if (Math.random() < 0.35) session.healHearts(1);
        soundEngine.sfx("chest");
        crate.destroy();
        return false;
      }
      return true;
    });
  }

  private talk(): void {
    const island = getIsland(this.islandId);
    const choice = island.choices[0];
    const session = runtime.requireSession();
    if (choice && !session.snapshot.choices.some((record) => record.choiceId === choice.id)) {
      const a = choice.options[0];
      const b = choice.options[1] ?? choice.options[0];
      if (!a || !b) return;
      runtime.dialogue = {
        choiceId: choice.id,
        speaker: choice.npcName.toUpperCase(),
        role: island.name.toUpperCase(),
        text: choice.prompt,
        portraitKey: "px_portrait_barkeep",
        optionA: {
          id: a.id,
          title: `[A] ${a.label.toUpperCase()}`,
          meta: `${a.heatDelta >= 0 ? "+" : ""}${a.heatDelta} Heat · ${a.goldDelta >= 0 ? "+" : ""}${a.goldDelta}g`,
        },
        optionB: {
          id: b.id,
          title: `[B] ${b.label.toUpperCase()}`,
          meta: `${b.heatDelta >= 0 ? "+" : ""}${b.heatDelta} Heat · ${b.goldDelta >= 0 ? "+" : ""}${b.goldDelta}g`,
        },
      };
      runtime.overlay = "dialogue";
      if (island.rumors[0]) {
        session.collectRumorSafe(island.rumors[0].id);
      }
      return;
    }
    if (island.rumors[0]) {
      session.collectRumorSafe(island.rumors[0].id);
      soundEngine.sfx("bottle");
    }
  }

  private choose(optionId: string): void {
    const dialogue = runtime.dialogue;
    if (!dialogue) return;
    try {
      runtime.requireSession().resolveChoice(dialogue.choiceId, optionId);
      soundEngine.sfx("coin");
    } catch {
      // Choice may already be resolved or gold-gated.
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

  private renderHud(): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    const island = getIsland(this.islandId);
    const artId = snap.echo.sockets[0];
    const def = artId ? ECHO_ARTS[artId] : null;
    this.hud.render({
      mode: "island",
      locationLabel: `TIER ${island.tier} · ${island.name.toUpperCase()}`,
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
      dashReady: this.dashCd <= 0,
    });
  }

  private bindDebug(): void {
    runtime.debugActions = {
      talk: () => {
        this.player.setPosition(this.npcs[0]?.x ?? 528, (this.npcs[0]?.y ?? 307) + 20);
        this.talk();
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
      newVoyage: () => {
        runtime.startNewVoyage();
        this.scene.start("sea");
      },
    };
  }
}
