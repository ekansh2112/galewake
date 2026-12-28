import Phaser from "phaser";
import { ECHO_ARTS } from "../core/echoArts";
import { UPGRADE_DEFS, UPGRADE_IDS, canPurchaseUpgrade, upgradeCost } from "../core/upgrades";
import { ISLANDS, allRumors, getBoss, getIsland } from "../core/worldData";
import { heatModifiers } from "../core/heatAndChoices";
import { MAX_UPGRADE_LEVEL } from "../core/types";
import type { EchoArtId, UpgradeId } from "../core/types";
import { PX_FONT, drawPixelButton, drawPixelPanel } from "../v7/pixelUi";
import { echoSigil, runtime } from "../game/runtime";
import { soundEngine } from "../audio/soundEngine";

export class OverlayLayer {
  private nodes: Phaser.GameObjects.GameObject[] = [];
  private zones: Phaser.GameObjects.Zone[] = [];
  private rendered: string = "unset";

  constructor(private readonly scene: Phaser.Scene) {}

  get blocking(): boolean {
    return runtime.overlay !== "none";
  }

  refresh(force = false): void {
    const key = `${runtime.overlay}:${runtime.dialogue?.choiceId ?? ""}:${runtime.claimed?.bossId ?? ""}:${runtime.requireSession().snapshot.gold}:${runtime.requireSession().snapshot.echo.sockets.join(",")}`;
    if (!force && key === this.rendered) return;
    this.rendered = key;
    this.clear();
    if (runtime.overlay === "none") return;
    const dim = this.scene.add.rectangle(640, 360, 1280, 720, 0x050b14, 0.62).setDepth(1190).setScrollFactor(0);
    this.nodes.push(dim);
    if (runtime.overlay === "howto") this.drawHowTo();
    if (runtime.overlay === "build") this.drawBuild();
    if (runtime.overlay === "log") this.drawLog();
    if (runtime.overlay === "dialogue") this.drawDialogue();
    if (runtime.overlay === "claimed") this.drawClaimed();
    if (runtime.overlay === "defeat") this.drawDefeat();
    if (runtime.overlay === "ending") this.drawEnding();
  }

  clear(): void {
    for (const zone of this.zones) zone.destroy();
    for (const node of this.nodes) node.destroy();
    this.zones = [];
    this.nodes = [];
    for (const child of [...this.scene.children.list]) {
      const depth = (child as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.GameObject).depth;
      if (typeof depth === "number" && depth >= 1190) {
        child.destroy();
      }
    }
  }

  private track<T extends Phaser.GameObjects.GameObject>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  private button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    onClick: () => void,
    variant: "gold" | "teal" | "slate" | "crimson" = "slate",
    sublabel?: string,
  ): void {
    const opts = sublabel
      ? { variant, sublabel, fontSize: "14px" }
      : { variant, fontSize: "14px" };
    drawPixelButton(this.scene, x, y, w, h, label, 1220, opts);
    const zone = this.scene.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setDepth(1230)
      .setScrollFactor(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      soundEngine.sfx("click");
      onClick();
      this.refresh(true);
    });
    this.zones.push(zone);
  }

  private text(x: number, y: number, value: string, size: string, color: string, origin = 0.5): void {
    this.track(
      this.scene.add
        .text(x, y, value, {
          fontFamily: PX_FONT,
          fontSize: size,
          fontStyle: "bold",
          color,
          align: "center",
          wordWrap: { width: 760 },
        })
        .setOrigin(origin, 0.5)
        .setDepth(1222)
        .setScrollFactor(0),
    );
  }

  private drawHowTo(): void {
    this.track(drawPixelPanel(this.scene, 220, 70, 840, 580, 1200));
    this.text(640, 110, "HOW TO PLAY", "26px", "#fae18c");
    this.text(
      640,
      300,
      [
        "Sail the Shattered Wake. Fog hides the sea until your hull cuts through it.",
        "WASD / stick to move. SPACE or J fires cannon / cutlass. SHIFT dashes with i-frames.",
        "L or Q looses the socketed Echo Art. R swaps sockets. E docks, talks, or sets sail.",
        "Rumor bottles and island whispers lock the Windglass needles onto true bearings.",
        "TAB or M opens the Captain's Log. B opens Echo Arts and gold upgrades.",
        "Claim all six islands, then break Admiral Veyra. Your choices write the ending.",
      ].join("\n\n"),
      "15px",
      "#eef5fc",
    );
    this.button(500, 560, 280, 52, "CLOSE", () => {
      runtime.overlay = "none";
    }, "gold");
  }

  private drawBuild(): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    this.track(drawPixelPanel(this.scene, 160, 50, 960, 620, 1200));
    this.text(640, 88, "ECHO ARTS & UPGRADES", "24px", "#fae18c");
    this.text(640, 118, `Gold ${snap.gold}g   ·   Heat x${heatModifiers(snap.heat).priceMultiplier.toFixed(2)} dock prices`, "13px", "#8ef7ff");

    const arts: EchoArtId[] = ["tempest-blade", "cinderwake", "tidebreaker", "ash-shadow"];
    arts.forEach((artId, index) => {
      const def = ECHO_ARTS[artId];
      const unlocked = snap.echo.unlocked.includes(artId);
      const x = 190 + (index % 2) * 460;
      const y = 150 + Math.floor(index / 2) * 130;
      this.track(this.scene.add.image(x + 28, y + 28, echoSigil(artId)).setScale(2).setDepth(1222).setScrollFactor(0));
      this.text(x + 60, y + 16, unlocked ? def.name.toUpperCase() : "LOCKED", "14px", unlocked ? "#fae18c" : "#7e99b8", 0);
      this.text(x + 60, y + 40, unlocked ? `Sea: ${def.sea.description}` : "Defeat the island guardian to wake this art.", "11px", "#dce8f5", 0);
      this.text(x + 60, y + 60, unlocked ? `Foot: ${def.foot.description}` : "", "11px", "#dce8f5", 0);
      if (unlocked) {
        this.button(x + 60, y + 78, 120, 32, "SOCKET 1", () => session.socketEchoArt(artId, 0), snap.echo.sockets[0] === artId ? "gold" : "teal");
        this.button(x + 190, y + 78, 120, 32, "SOCKET 2", () => session.socketEchoArt(artId, 1), snap.echo.sockets[1] === artId ? "gold" : "slate");
      }
    });

    UPGRADE_IDS.forEach((upgradeId, index) => {
      const def = UPGRADE_DEFS[upgradeId];
      const level = snap.upgrades[upgradeId];
      const x = 190 + index * 230;
      const y = 430;
      this.text(x + 100, y, `${def.name.toUpperCase()}  ${level}/${MAX_UPGRADE_LEVEL}`, "13px", "#f2e8cf");
      const check = canPurchaseUpgrade({
        upgrades: snap.upgrades,
        upgradeId,
        gold: snap.gold,
        heat: snap.heat,
      });
      const label = level >= MAX_UPGRADE_LEVEL ? "MAX" : `BUY ${check.cost}g`;
      this.button(x + 20, y + 24, 180, 40, label, () => {
        if (check.ok) {
          session.buyUpgrade(upgradeId as UpgradeId);
          soundEngine.sfx("coin");
        }
      }, check.ok ? "gold" : "slate");
      if (level < MAX_UPGRADE_LEVEL) {
        void upgradeCost(upgradeId, level, snap.heat);
      }
    });

    this.button(500, 600, 280, 48, "CLOSE", () => {
      runtime.overlay = "none";
    }, "slate");
  }

  private drawLog(): void {
    const snap = runtime.requireSession().snapshot;
    this.track(drawPixelPanel(this.scene, 180, 50, 920, 620, 1200));
    this.text(640, 88, "CAPTAIN'S RUMOR JOURNAL", "24px", "#fae18c");
    const rumors = allRumors().filter((rumor) => snap.rumors.collectedIds.includes(rumor.id));
    const rumorText =
      rumors.length === 0
        ? "No confirmed rumors yet. Bottles at sea and island whispers lock the Windglass."
        : rumors.map((rumor) => `• ${rumor.text}`).join("\n");
    this.text(640, 180, rumorText, "14px", "#eef5fc");

    ISLANDS.forEach((island, index) => {
      const claimed = snap.claimedIslandIds.includes(island.id);
      const discovered = snap.discoveredIslandIds.includes(island.id);
      const badge = claimed ? "CLAIMED" : discovered ? "SIGHTED" : "UNCHARTED";
      const y = 280 + index * 42;
      this.text(280, y, `TIER ${island.tier}  ${island.name.toUpperCase()}`, "14px", "#fae18c", 0);
      this.text(860, y, badge, "13px", claimed ? "#6ef7ff" : "#f2e8cf", 0);
    });

    const heat = heatModifiers(snap.heat);
    this.text(
      640,
      545,
      `ARMADA HEAT ${snap.heat}/3   patrols ${Math.round(heat.patrolDensity * 100)}%   bounty ${Math.round(heat.bountyHunterChance * 100)}%   repairs ${heat.repairFee}g`,
      "13px",
      "#ffb0b8",
    );
    this.button(500, 590, 280, 48, "CLOSE", () => {
      runtime.overlay = "none";
    }, "slate");
  }

  private drawDialogue(): void {
    const dialogue = runtime.dialogue;
    if (!dialogue) return;
    this.track(drawPixelPanel(this.scene, 196, 430, 888, 250, 1200));
    this.track(
      this.scene.add.image(260, 500, dialogue.portraitKey).setScale(3).setDepth(1222).setScrollFactor(0),
    );
    this.text(340, 460, `${dialogue.speaker}  [${dialogue.role}]`, "15px", "#fae18c", 0);
    this.text(340, 510, dialogue.text, "14px", "#eef5fc", 0);
    this.button(220, 575, 400, 70, dialogue.optionA.title, () => {
      runtime.debugActions.choose?.(dialogue.optionA.id);
    }, "teal", dialogue.optionA.meta);
    this.button(640, 575, 400, 70, dialogue.optionB.title, () => {
      runtime.debugActions.choose?.(dialogue.optionB.id);
    }, "crimson", dialogue.optionB.meta);
  }

  private drawClaimed(): void {
    const claimed = runtime.claimed;
    if (!claimed) return;
    const island = getIsland(claimed.islandId);
    const boss = getBoss(claimed.bossId);
    const snap = runtime.requireSession().snapshot;
    this.track(drawPixelPanel(this.scene, 224, 68, 832, 584, 1200, { border: 0xf2c962 }));
    this.text(640, 112, `ISLAND CLAIMED — ${island.name.toUpperCase()}`, "26px", "#fae18c");
    this.text(640, 150, `${snap.claimedIslandIds.length} / 6 ARCHIPELAGO ISLANDS UNDER YOUR PENNANT`, "13px", "#6ef7ff");
    this.text(640, 200, `${boss.name} has fallen. The quay answers to your pennant.`, "15px", "#eef5fc");
    if (claimed.artId) {
      const def = ECHO_ARTS[claimed.artId];
      this.track(this.scene.add.image(640, 270, echoSigil(claimed.artId)).setScale(3).setDepth(1222).setScrollFactor(0));
      this.text(640, 320, `ECHO ART UNLOCKED — ${def.name.toUpperCase()}`, "16px", "#8ef7ff");
      this.text(640, 350, def.sea.description, "13px", "#dce8f5");
      this.button(360, 390, 240, 48, "EQUIP", () => {
        runtime.requireSession().socketEchoArt(claimed.artId!, 0);
      }, "gold");
    }
    this.text(640, 460, `Reward ${boss.rewards.gold}g    Heat ${snap.heat}/3    Purse ${snap.gold}g`, "14px", "#fae18c");
    this.button(500, 530, 280, 52, "RETURN TO SHIP", () => {
      runtime.overlay = "none";
      runtime.debugActions.setSail?.();
    }, "teal");
  }

  private drawDefeat(): void {
    this.track(drawPixelPanel(this.scene, 260, 140, 760, 420, 1200, { border: 0xd93848 }));
    this.text(640, 200, "SHIPWRECKED", "28px", "#ff8a95");
    this.text(640, 260, "The Wake takes a hull, never a claimed island or a woken Echo Art.", "15px", "#eef5fc");
    this.text(640, 310, `Salvage fee ${runtime.lastSalvageFee}g   ·   Safe dock ${getIsland(runtime.lastSalvageDock).name}`, "14px", "#fae18c");
    this.button(500, 420, 280, 56, "RELAUNCH SHIP", () => {
      runtime.overlay = "none";
      runtime.debugActions.setSail?.();
    }, "gold");
  }

  private drawEnding(): void {
    const snap = runtime.requireSession().snapshot;
    const ending = snap.ending ?? "broker";
    const titles = {
      liberator: "THE LIBERATOR",
      corsair: "THE CORSAIR",
      broker: "THE BROKER",
    } as const;
    this.track(drawPixelPanel(this.scene, 200, 70, 880, 580, 1200, { border: 0xf2c962 }));
    this.text(640, 120, titles[ending], "30px", "#fae18c");
    this.text(640, 170, "Admiral Veyra's pennant is down. The Shattered Wake chooses a captain.", "15px", "#eef5fc");
    this.text(
      640,
      280,
      `Islands claimed ${snap.claimedIslandIds.length}/6\nGold ${snap.gold}g\nHeat ${snap.heat}/3\nRumors ${snap.rumors.collectedIds.length}\nPlaytime ${Math.round(snap.playtimeMs / 1000)}s`,
      "16px",
      "#8ef7ff",
    );
    this.button(280, 500, 300, 56, "KEEP EXPLORING", () => {
      runtime.overlay = "none";
      runtime.debugActions.setSail?.();
    }, "teal");
    this.button(700, 500, 300, 56, "NEW VOYAGE", () => {
      runtime.overlay = "none";
      runtime.debugActions.newVoyage?.();
    }, "gold");
  }
}
