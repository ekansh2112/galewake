import Phaser from "phaser";
import { PX_FONT, drawPixelButton, drawPixelPanel } from "../v7/pixelUi";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";

export class TitleScene extends Phaser.Scene {
  private overlays!: OverlayLayer;
  private clouds: Phaser.GameObjects.Image[] = [];
  private sloop!: Phaser.GameObjects.Image;
  private musicLabel!: Phaser.GameObjects.Text;
  private sfxLabel!: Phaser.GameObjects.Text;

  constructor() {
    super("title");
  }

  create(): void {
    runtime.sceneKey = "title";
    runtime.overlay = "none";
    soundEngine.playMusic("title");
    this.cameras.main.setBackgroundColor("#105875");
    this.drawOcean();
    this.drawLandmarks();
    this.drawMenu();
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();

    this.input.once("pointerdown", () => soundEngine.unlock());
    this.input.keyboard?.once("keydown", () => soundEngine.unlock());
  }

  update(time: number, delta: number): void {
    this.sloop.y = 430 + Math.sin(time / 420) * 6;
    this.sloop.rotation = Math.sin(time / 700) * 0.04;
    const dtSec = Math.max(0, delta) / 1000;
    for (const cloud of this.clouds) {
      cloud.x += 11.25 * dtSec;
      if (cloud.x > 1360) cloud.x = -80;
    }
    this.overlays.refresh();
    runtime.publishInspection({
      player: { x: 0, y: 0 },
      ship: { x: 0, y: 0 },
      joystick: { baseX: 128, baseY: 592, knobX: 128, knobY: 592, dx: 0, dy: 0, active: false },
      colliders: [],
      water: [],
      interactTarget: null,
      hudTop: 18,
      chestsRemaining: 0,
      guardsAlive: 0,
      bossHp: 0,
      bossPhase: 0,
      bossDefeated: false,
      dashReady: true,
      patrolCount: 0,
      patrolHp: 0,
      ui: [],
      swingActive: false,
      lastDamage: 0,
      lootPopup: null,
      marinesChasing: 0,
      echoCooldown: 0,
      ...runtime.sessionFields(),
    });
  }

  private drawOcean(): void {
    if (this.textures.exists("title_ocean")) {
      this.textures.remove("title_ocean");
    }
    const oceanTex = this.textures.createCanvas("title_ocean", 320, 180);
    if (oceanTex) {
      const ctx = oceanTex.getContext();
      ctx.imageSmoothingEnabled = false;
      for (let y = 0; y < 180; y += 1) {
        for (let x = 0; x < 320; x += 1) {
          const dx = (x - 158) / 155;
          const dy = (y - 84) / 96;
          const d = Math.sqrt(dx * dx + dy * dy) + ((x + y) % 2 === 0 ? 0.04 : -0.04);
          if (d < 0.42) ctx.fillStyle = "#26a2c4";
          else if (d < 0.72) ctx.fillStyle = "#1d89ab";
          else if (d < 0.98) ctx.fillStyle = "#167191";
          else ctx.fillStyle = "#105875";
          ctx.fillRect(x, y, 1, 1);
        }
      }
      oceanTex.refresh();
      oceanTex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    this.add.image(640, 360, "title_ocean").setScale(4).setDepth(0);

    for (const [cx, cy] of [
      [180, 220],
      [420, 540],
      [860, 180],
      [1040, 500],
      [300, 600],
    ] as Array<[number, number]>) {
      const cloud = this.add.image(cx, cy, "px_cloud_puff").setScale(3).setDepth(4).setAlpha(0.9);
      this.clouds.push(cloud);
    }
  }

  private drawLandmarks(): void {
    this.add.image(1088, 168, "px_volcano_island").setScale(2.4).setDepth(10);
    this.add.image(1020, 198, "px_palm_tree").setScale(1.8).setDepth(11);
    this.add.image(1148, 196, "px_palm_tree").setScale(1.8).setDepth(11);
    const islet = this.add.graphics().setDepth(12);
    islet.fillStyle(0x52d6d0, 0.42);
    islet.fillEllipse(250, 520, 150, 80);
    islet.fillStyle(0xe8c982, 1);
    islet.fillEllipse(250, 520, 100, 50);
    islet.fillStyle(0x4ea352, 1);
    islet.fillEllipse(246, 516, 64, 30);
    this.add.image(230, 490, "px_palm_tree").setScale(2.1).setDepth(13);
    this.add.image(270, 486, "px_lighthouse_small").setScale(1.7).setDepth(14);
    this.sloop = this.add.image(300, 560, "px_player_sloop").setScale(2.2).setDepth(16);
  }

  private drawMenu(): void {
    drawPixelPanel(this, 340, 36, 600, 92, 40, { border: 0xf2c962 });
    this.add
      .text(640, 68, "GALEWAKE", {
        fontFamily: PX_FONT,
        fontSize: "46px",
        fontStyle: "bold",
        color: "#fae18c",
      })
      .setOrigin(0.5)
      .setDepth(42);
    this.add
      .text(640, 104, "THE SHATTERED WAKE  ·  OFFLINE 2D SEA RPG", {
        fontFamily: PX_FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#8ef7ff",
      })
      .setOrigin(0.5)
      .setDepth(42);

    drawPixelPanel(this, 390, 168, 500, 360, 40);
    const summary = runtime.continueSummary;
    if (summary) {
      drawPixelButton(this, 430, 196, 420, 70, "CONTINUE VOYAGE", 42, {
        variant: "gold",
        fontSize: "22px",
        sublabel: `${summary.claimedIslandCount}/6 Islands Claimed · ${summary.gold}g · Heat ${summary.heat}/3`,
      });
      this.add.zone(640, 231, 420, 70).setInteractive({ useHandCursor: true }).on("pointerdown", () => {
        void this.continueVoyage();
      });
    }

    const newY = summary ? 280 : 210;
    drawPixelButton(this, 430, newY, 420, 70, "NEW VOYAGE", 42, {
      variant: "teal",
      fontSize: "22px",
      sublabel: "Start fresh on an uncharted archipelago",
    });
    this.add.zone(640, newY + 35, 420, 70).setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      this.newVoyage();
    });

    const howY = summary ? 364 : 294;
    drawPixelButton(this, 430, howY, 420, 58, "HOW TO PLAY", 42, { variant: "slate", fontSize: "22px" });
    this.add.zone(640, howY + 29, 420, 58).setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      runtime.overlay = "howto";
      this.overlays.refresh();
    });

    this.add
      .text(640, 470, "AUTOSAVE READY  ·  LOCAL DEVICE STORAGE", {
        fontFamily: PX_FONT,
        fontSize: "16px",
        color: "#f8fafc",
      })
      .setOrigin(0.5)
      .setDepth(42);
    this.add
      .text(640, 496, "v1.0 ANDROID BUILD  ·  100% SOLO OFFLINE", {
        fontFamily: PX_FONT,
        fontSize: "16px",
        color: "#dce8f5",
      })
      .setOrigin(0.5)
      .setDepth(42);

    drawPixelButton(this, 1028, 28, 112, 48, "MUSIC", 42, { variant: "slate", fontSize: "18px" });
    drawPixelButton(this, 1150, 28, 112, 48, "SFX", 42, { variant: "slate", fontSize: "18px" });
    this.musicLabel = this.add
      .text(1084, 88, soundEngine.musicMuted ? "MUSIC OFF" : "MUSIC ON", {
        fontFamily: PX_FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5)
      .setDepth(43);
    this.sfxLabel = this.add
      .text(1206, 88, soundEngine.sfxMuted ? "SFX OFF" : "SFX ON", {
        fontFamily: PX_FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f8fafc",
      })
      .setOrigin(0.5)
      .setDepth(43);
    this.add.zone(1084, 52, 112, 48).setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      soundEngine.unlock();
      soundEngine.toggleMusic();
      this.musicLabel.setText(soundEngine.musicMuted ? "MUSIC OFF" : "MUSIC ON");
    });
    this.add.zone(1206, 52, 112, 48).setInteractive({ useHandCursor: true }).on("pointerdown", () => {
      soundEngine.unlock();
      soundEngine.toggleSfx();
      this.sfxLabel.setText(soundEngine.sfxMuted ? "SFX OFF" : "SFX ON");
    });
  }

  private newVoyage(): void {
    soundEngine.unlock();
    soundEngine.sfx("click");
    runtime.startNewVoyage();
    this.scene.start("sea");
  }

  private async continueVoyage(): Promise<void> {
    soundEngine.unlock();
    soundEngine.sfx("click");
    await runtime.continueExisting();
    const snap = runtime.requireSession().snapshot;
    if (snap.player.dockedIslandId) {
      runtime.pendingIsland = snap.player.dockedIslandId;
      this.scene.start("island");
    } else {
      this.scene.start("sea");
    }
  }

  private bindDebug(): void {
    runtime.debugActions = {
      newVoyage: () => this.newVoyage(),
      continueVoyage: () => this.continueVoyage(),
      closeOverlay: () => {
        runtime.overlay = "none";
        this.overlays.refresh();
      },
      autosave: async () => {
        await runtime.requireSession().autosave();
        runtime.continueSummary = runtime.requireSession().continueSummary();
      },
      returnToTitle: () => {
        runtime.overlay = "none";
        if (runtime.session) {
          runtime.continueSummary = runtime.session.continueSummary();
        }
        this.scene.restart();
      },
    };
  }
}
