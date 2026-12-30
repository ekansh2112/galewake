import Phaser from "phaser";
import { OverlayLayer } from "../ui/overlays";
import { runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";
import { haptics } from "../ui/haptics";
import {
  PARTY_ATLAS,
  PARTY_COLORS,
  PARTY_PX,
  burst,
  goToScene,
  partyButton,
  partyPanel,
  partyText,
  popIn,
  type PartyButtonOptions,
} from "../ui/partyKit";

export class TitleScene extends Phaser.Scene {
  private overlays!: OverlayLayer;
  private clouds: Phaser.GameObjects.Image[] = [];
  private sloop!: Phaser.GameObjects.Image;
  private hero!: Phaser.GameObjects.Sprite;
  private buttons: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];

  constructor() {
    super("title");
  }

  create(): void {
    runtime.sceneKey = "title";
    runtime.overlay = "none";
    soundEngine.playMusic("title");
    this.data.reset();
    this.clouds = [];
    this.cameras.main.setBackgroundColor("#105875");
    this.cameras.main.fadeIn(160, 27, 16, 53);
    this.drawOcean();
    this.drawLandmarks();
    this.drawHero();
    this.drawMenu();
    this.overlays = new OverlayLayer(this);
    this.bindDebug();
    runtime.publishDebug();

    this.input.once("pointerdown", () => soundEngine.unlock());
    this.input.keyboard?.once("keydown", () => soundEngine.unlock());
  }

  update(time: number, delta: number): void {
    this.sloop.y = 560 + Math.sin(time / 420) * 6;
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
      ui: this.buttons,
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
    this.add.image(1120, 300, "px_volcano_island").setScale(2.4).setDepth(10);
    this.add.image(1050, 330, "px_palm_tree").setScale(1.8).setDepth(11);
    this.add.image(1182, 326, "px_palm_tree").setScale(1.8).setDepth(11);
    this.sloop = this.add.image(1010, 560, "px_player_sloop").setScale(2.4).setDepth(16);

    // Sandbar the captain stands on.
    const islet = this.add.graphics().setDepth(12);
    islet.fillStyle(0x52d6d0, 0.42);
    islet.fillEllipse(205, 600, 320, 116);
    islet.fillStyle(0xe8c982, 1);
    islet.fillEllipse(205, 600, 250, 78);
    islet.fillStyle(0x4ea352, 1);
    islet.fillEllipse(200, 592, 170, 42);
    this.add.image(92, 540, "px_palm_tree").setScale(2.4).setDepth(13);
    this.add.image(318, 548, "px_lighthouse_small").setScale(1.8).setDepth(13);
  }

  private drawHero(): void {
    if (!this.anims.exists("hero_idle")) {
      this.anims.create({
        key: "hero_idle",
        frames: [0, 1, 2, 1, 0, 0, 1, 2, 1, 0, 3, 0].map((i) => ({ key: PARTY_ATLAS, frame: `hero_${i}` })),
        frameRate: 6,
        repeat: -1,
      });
    }
    this.add.image(205, 596, PARTY_ATLAS, "shadow_oval").setScale(PARTY_PX + 1).setDepth(14);
    this.hero = this.add.sprite(205, 600, PARTY_ATLAS, "hero_0").setOrigin(0.5, 1).setScale(5).setDepth(15);
    this.hero.play("hero_idle");
    // Breathing squash-and-stretch on top of the frame animation.
    this.tweens.add({
      targets: this.hero,
      scaleX: 5.15,
      scaleY: 4.85,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
      delay: 600,
    });
    popIn(this, this.hero, 120);
  }

  private drawMenu(): void {
    const logo = partyText(this, 640, 72, "GALEWAKE", 84, PARTY_COLORS.yellow).setDepth(42);
    popIn(this, logo, 0);
    this.tweens.add({ targets: logo, angle: { from: -1.5, to: 1.5 }, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 640 });
    this.time.delayedCall(260, () => burst(this, 640, 80, 18));

    const ribbon = this.add.container(640, 136).setDepth(41);
    ribbon.add(this.add.nineslice(0, 0, PARTY_ATLAS, "ribbon", 120, 12, 6, 6, 5, 5).setScale(PARTY_PX));
    ribbon.add(partyText(this, 0, -3, "THE SHATTERED WAKE", 22));
    popIn(this, ribbon, 80);

    const summary = runtime.continueSummary;
    const panelBottom = summary ? 446 : 376;
    partyPanel(this, 396, 170, 488, panelBottom - 170).setDepth(30);

    // Button centres match the earlier layout, so taps, Maestro flows and the a11y anchor stay put.
    this.buttons = [];
    if (summary) {
      this.addMenuButton("continue", 231, 76, {
        color: "orange",
        label: "CONTINUE VOYAGE",
        labelSize: 26,
        sublabel: `${summary.claimedIslandCount}/6 Islands · ${summary.gold}g · Heat ${summary.heat}/3`,
        delayMs: 110,
        onPress: () => void this.continueVoyage(),
      });
    }
    this.addMenuButton("new-voyage", summary ? 315 : 245, 70, {
      color: "green",
      label: "NEW VOYAGE",
      labelSize: 30,
      delayMs: 110,
      onPress: () => this.newVoyage(),
    });
    this.addMenuButton("how-to-play", summary ? 393 : 323, 62, {
      color: "blue",
      label: "HOW TO PLAY",
      labelSize: 26,
      delayMs: 90,
      onPress: () => {
        runtime.overlay = "howto";
        this.overlays.refresh();
      },
    });

    partyText(this, 640, 694, "AUTOSAVE READY  ·  100% SOLO OFFLINE", 16, PARTY_COLORS.cream).setDepth(42);

    this.addToggle("music", 1012, "icon_music", "MUSIC", () => soundEngine.musicMuted, () => soundEngine.toggleMusic());
    this.addToggle("sfx", 1100, "icon_sound", "SOUND", () => soundEngine.sfxMuted, () => soundEngine.toggleSfx());
    this.addToggle("vibration", 1188, "icon_vibrate", "VIBRATE", () => haptics.muted, () => haptics.toggle());
  }

  private addMenuButton(id: string, cy: number, h: number, opts: PartyButtonOptions): void {
    const button = partyButton(this, 640, cy, 420, h, opts);
    button.container.setDepth(40);
    popIn(this, button.container, 140 + this.buttons.length * 70);
    this.buttons.push({ id, ...button.rect });
  }

  private addToggle(id: string, cx: number, icon: string, label: string, isOff: () => boolean, toggle: () => void): void {
    const off = this.add.image(0, -6, PARTY_ATLAS, "icon_off").setScale(PARTY_PX);
    const button = partyButton(this, cx, 52, 76, 68, {
      color: isOff() ? "gray" : "purple",
      icon,
      onPress: () => {
        soundEngine.unlock();
        toggle();
        button.setColor(isOff() ? "gray" : "purple");
        off.setVisible(isOff());
      },
    });
    button.container.add(off).setDepth(40);
    off.setVisible(isOff());
    partyText(this, cx, 104, label, 16).setDepth(42);
    popIn(this, button.container, 300 + this.buttons.length * 40);
    this.buttons.push({ id, ...button.rect });
  }

  private newVoyage(): void {
    soundEngine.unlock();
    runtime.startNewVoyage();
    goToScene(this, "sea");
  }

  private async continueVoyage(): Promise<void> {
    soundEngine.unlock();
    await runtime.continueExisting();
    const snap = runtime.requireSession().snapshot;
    if (snap.player.dockedIslandId) {
      runtime.pendingIsland = snap.player.dockedIslandId;
      goToScene(this, "island");
    } else {
      goToScene(this, "sea");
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
