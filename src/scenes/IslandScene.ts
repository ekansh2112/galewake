import Phaser from "phaser";
import { getBoss, getIsland } from "../core/worldData";
import type { IslandId } from "../core/types";
import { getIslandLayout, isOnPier, slideMove } from "../core/islandLayout";
import { ECHO_ARTS } from "../core/echoArts";
import { GameControls } from "../input/controls";
import { FOOT_DASH_SPEED, FOOT_WALK_SPEED } from "../input/stickMath";
import { LiveHud, echoChargeRatio, socketsShowSwap } from "../ui/liveHud";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";
import { FONT } from "../ui/fonts";
import { HUD_UI } from "../ui/layout";
import { PX_FONT } from "../v7/pixelUi";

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
  private ship!: Phaser.GameObjects.Image;
  private facing = 1;
  private attackCd = 0;
  private dashMs = 0;
  private dashCd = 0;
  private walkBob = 0;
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
    const layout = getIslandLayout(this.islandId);
    this.player = this.add.image(layout.spawn.x, layout.spawn.y, "tiny_dungeon", 112).setScale(3.4).setDepth(40);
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
    this.controls.showSwap = socketsShowSwap();
    this.controls.showInteract = this.prompt !== null && runtime.overlay === "none";
    this.controls.update(dt);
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
    runtime.publishInspection(this.inspect());
  }

  private buildMap(): void {
    const island = getIsland(this.islandId);
    const layout = getIslandLayout(this.islandId);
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
    pier.fillRect(layout.pier.x, layout.pier.y, layout.pier.w, layout.pier.h);
    pier.fillStyle(island.biome === "cinder-volcanic" ? 0x635b6b : 0x9e6738, 1);
    pier.fillRect(layout.pier.x + 4, layout.pier.y + 4, layout.pier.w - 8, layout.pier.h - 8);
    this.ship = this.add
      .image(layout.ship.x, layout.ship.y, "px_player_sloop")
      .setScale(2.4)
      .setRotation(1.57)
      .setDepth(22);

    for (const house of layout.houses) {
      this.buildHouse(house.x, house.y, house.redRoof);
    }
    if (island.biome === "bell-market") {
      for (const x of [500, 640, 820, 980]) {
        this.add.image(x, 322, "px_market_stall").setScale(3).setDepth(26);
      }
    }
    if (island.biome === "glass-reef") {
      this.add.image(900, 220, "px_shrine_pedestal").setScale(2.6).setDepth(26);
    }
    if (island.biome === "mire-mangrove") {
      this.add.image(980, 260, "px_swamp_lantern").setScale(2.4).setDepth(24);
      this.add.image(700, 300, "px_swamp_lantern").setScale(2.2).setDepth(24);
    }
    if (island.biome === "iron-citadel") {
      this.add.image(500, 160, "px_armada_banner").setScale(2.6).setDepth(24);
      this.add.image(900, 160, "px_armada_banner").setScale(2.6).setDepth(24);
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
    }
    for (const tree of layout.trees) {
      const key = island.biome === "mire-mangrove" ? "px_mangrove" : island.biome === "glass-reef" ? "px_coral" : "px_palm_tree";
      this.add.image(tree.x, tree.y, key).setScale(2.4).setDepth(24);
    }

    const choice = island.choices[0];
    this.npcs.push({
      sprite: this.add.image(layout.npc.x, layout.npc.y, "tiny_dungeon", 86).setScale(3.4).setDepth(35),
      x: layout.npc.x,
      y: layout.npc.y,
      choiceId: choice?.id ?? null,
      rumorId: island.rumors[0]?.id ?? null,
      name: choice?.npcName ?? "Harbor Voice",
    });
    this.add.image(layout.npc.x + 6, layout.npc.y - 48, "px_bottle_bubble").setScale(2.2).setDepth(45);

    for (const chestPos of layout.chests) {
      const chest = this.add.image(chestPos.x, chestPos.y, "tiny_dungeon", 89).setScale(3).setDepth(26);
      this.crates.push(chest);
    }

    const heat = runtime.requireSession().snapshot.heat;
    const guardCount = island.tier + heat;
    for (let i = 0; i < guardCount; i += 1) {
      const x = 860 + i * 70;
      const y = 340 + (i % 2) * 50;
      const sprite = this.add.image(x, y, "tiny_dungeon", 96).setScale(3.4).setDepth(36);
      this.guards.push({ sprite, x, y, hp: 28 + island.tier * 8, homeX: x, homeY: y });
    }

    const boss = getBoss(island.bossId);
    this.add.image(layout.bossGate.x - 28, layout.bossGate.y - 20, "px_iron_wall").setScale(3.2).setDepth(20);
    this.add.image(layout.bossGate.x + 28, layout.bossGate.y - 20, "px_iron_wall").setScale(3.2).setDepth(20);
    this.add.image(layout.bossGate.x, layout.bossGate.y + 18, "tiny_dungeon", 57).setScale(3.2).setDepth(21);
    this.add
      .text(layout.bossGate.x, layout.bossGate.y - 78, runtime.requireSession().snapshot.bosses[boss.id].defeated ? "CLAIMED" : "BOSS GATE", {
        fontFamily: PX_FONT,
        fontSize: FONT.hud,
        fontStyle: "bold",
        color: "#fde047",
      })
      .setOrigin(0.5)
      .setDepth(21);
  }

  private place(sheet: string, frame: number, col: number, row: number, depth: number): void {
    const T = 48;
    this.add.image(col * T + T / 2, row * T + T / 2, sheet, frame).setScale(3).setDepth(depth);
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

  private walk(axisX: number, axisY: number, dt: number): void {
    const layout = getIslandLayout(this.islandId);
    const speed = (this.dashMs > 0 ? FOOT_DASH_SPEED : FOOT_WALK_SPEED) * (dt / 1000);
    const nx = this.player.x + axisX * speed;
    const ny = this.player.y + axisY * speed;
    const next = slideMove(layout, this.player.x, this.player.y, nx, ny, 16);
    this.player.setPosition(next.x, next.y);
    if (axisX !== 0 || axisY !== 0) {
      this.walkBob += dt / 90;
      this.player.y += Math.sin(this.walkBob) * 1.4;
      if (axisX !== 0) this.facing = axisX > 0 ? 1 : -1;
      this.player.setFlipX(this.facing < 0);
    }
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
    const layout = getIslandLayout(this.islandId);
    if (isOnPier(layout, this.player.x, this.player.y) || (this.player.x < 360 && this.player.y > 320 && this.player.y < 430)) {
      this.prompt = "SET SAIL";
      return;
    }
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, layout.bossGate.x, layout.bossGate.y) < 80) {
      const boss = getBoss(getIsland(this.islandId).bossId);
      this.prompt = runtime.requireSession().snapshot.bosses[boss.id].defeated ? "CLAIMED GATE" : "ENTER BOSS";
      return;
    }
    for (const npc of this.npcs) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, npc.x, npc.y) < 70) {
        this.prompt = `TALK: ${npc.name.toUpperCase()}`;
        return;
      }
    }
    for (const crate of this.crates) {
      if (crate.active && Phaser.Math.Distance.Between(this.player.x, this.player.y, crate.x, crate.y) < 46) {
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
          title: a.label.toUpperCase(),
          meta: `${a.heatDelta >= 0 ? "+" : ""}${a.heatDelta} Heat · ${a.goldDelta >= 0 ? "+" : ""}${a.goldDelta}g`,
        },
        optionB: {
          id: b.id,
          title: b.label.toUpperCase(),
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
      joystick: this.controls.visual(),
      showSwap: socketsShowSwap(),
    });
  }

  private inspect() {
    const layout = getIslandLayout(this.islandId);
    return {
      player: { x: this.player.x, y: this.player.y },
      ship: { x: this.ship.x, y: this.ship.y },
      joystick: this.controls.visual(),
      colliders: layout.colliders,
      water: [layout.water],
      interactTarget: this.prompt,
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
      ...runtime.sessionFields(),
    };
  }

  private bindDebug(): void {
    runtime.debugActions = {
      talk: () => {
        this.player.setPosition(this.npcs[0]?.x ?? 560, (this.npcs[0]?.y ?? 404) + 20);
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
      shipwreck: () => {
        runtime.requireSession().forceShipwreck();
      },
      grantGold: (amount) => runtime.requireSession().addGold(amount),
      healFull: () => runtime.requireSession().healFull(),
      setHeat: (heat) => runtime.requireSession().setHeat(heat),
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      placeAt: (x, y) => this.player.setPosition(x, y),
      placeNearGuard: () => {
        const guard = this.guards[0];
        if (!guard) return;
        this.player.setPosition(guard.x - 36, guard.y);
      },
      unlockEcho: (artId) => runtime.requireSession().unlockEcho(artId),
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
