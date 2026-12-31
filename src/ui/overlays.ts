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
import { FONT } from "./fonts";
import { MOBILE_HOW_TO_PLAY_LINES } from "./howToPlay";

export type DefeatKind = "sea" | "island" | "boss";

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
    fontSize: string = FONT.button,
  ): void {
    const opts = sublabel ? { variant, sublabel, fontSize } : { variant, fontSize };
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
    this.track(drawPixelPanel(this.scene, 180, 48, 920, 624, 1200));
    this.text(640, 92, "HOW TO PLAY", FONT.heading, "#fae18c");
    this.text(640, 300, MOBILE_HOW_TO_PLAY_LINES.join("\n"), FONT.body, "#f8fafc");
    this.button(500, 600, 280, 56, "CLOSE", () => {
      runtime.overlay = "none";
    }, "gold");
  }

  private drawBuild(): void {
    const session = runtime.requireSession();
    const snap = session.snapshot;
    this.track(drawPixelPanel(this.scene, 140, 36, 1000, 648, 1200));
    this.text(640, 78, "ECHO ARTS & UPGRADES", FONT.heading, "#fae18c");
    this.text(640, 116, `Gold ${snap.gold}g   ·   Heat x${heatModifiers(snap.heat).priceMultiplier.toFixed(2)} dock prices`, FONT.body, "#8ef7ff");

    const arts: EchoArtId[] = ["tempest-blade", "cinderwake", "tidebreaker", "ash-shadow"];
    arts.forEach((artId, index) => {
      const def = ECHO_ARTS[artId];
      const unlocked = snap.echo.unlocked.includes(artId);
      const x = 180 + (index % 2) * 470;
      const y = 148 + Math.floor(index / 2) * 140;
      this.track(this.scene.add.image(x + 28, y + 28, echoSigil(artId)).setScale(2).setDepth(1222).setScrollFactor(0));
      this.text(x + 60, y + 16, unlocked ? def.name.toUpperCase() : "LOCKED", FONT.body, unlocked ? "#fae18c" : "#7e99b8", 0);
      this.text(x + 60, y + 42, unlocked ? `Sea: ${def.sea.description}` : "Defeat the island guardian to wake this art.", "16px", "#dce8f5", 0);
      this.text(x + 60, y + 64, unlocked ? `Foot: ${def.foot.description}` : "", "16px", "#dce8f5", 0);
      if (unlocked) {
        this.button(x + 60, y + 84, 130, 36, "SOCKET 1", () => session.socketEchoArt(artId, 0), snap.echo.sockets[0] === artId ? "gold" : "teal");
        this.button(x + 200, y + 84, 130, 36, "SOCKET 2", () => session.socketEchoArt(artId, 1), snap.echo.sockets[1] === artId ? "gold" : "slate");
      }
    });

    UPGRADE_IDS.forEach((upgradeId, index) => {
      const def = UPGRADE_DEFS[upgradeId];
      const level = snap.upgrades[upgradeId] ?? 0;
      const x = 158 + index * 188;
      const y = 450;
      this.text(x + 84, y, `${def.name.toUpperCase()}  ${level}/${MAX_UPGRADE_LEVEL}`, "16px", "#f8fafc");
      const check = canPurchaseUpgrade({
        upgrades: snap.upgrades,
        upgradeId,
        gold: snap.gold,
        heat: snap.heat,
      });
      const label = level >= MAX_UPGRADE_LEVEL ? "MAX" : `BUY ${check.cost}g`;
      this.button(x, y + 24, 168, 44, label, () => {
        if (check.ok) {
          session.buyUpgrade(upgradeId as UpgradeId);
          soundEngine.sfx("coin");
        }
      }, check.ok ? "gold" : "slate");
      if (level < MAX_UPGRADE_LEVEL) {
        void upgradeCost(upgradeId, level, snap.heat);
      }
    });

    this.button(500, 612, 280, 52, "CLOSE", () => {
      runtime.overlay = "none";
    }, "slate");
  }

  private drawLog(): void {
    const snap = runtime.requireSession().snapshot;
    this.track(drawPixelPanel(this.scene, 160, 36, 960, 648, 1200));
    this.text(640, 78, "CAPTAIN'S RUMOR JOURNAL", FONT.heading, "#fae18c");
    const rumors = allRumors().filter((rumor) => snap.rumors.collectedIds.includes(rumor.id));
    const rumorText =
      rumors.length === 0
        ? "No confirmed rumors yet. Bottles at sea and island whispers lock the Windglass."
        : rumors
            .slice(-4)
            .map((rumor) => `• ${rumor.text}`)
            .join("\n");
    this.text(640, 150, rumorText, FONT.body, "#eef5fc");
    const aid = snap.choices.filter((choice) => choice.stance === "aid").length;
    const crime = snap.choices.filter((choice) => choice.stance === "smuggle" || choice.stance === "raid").length;
    const broker = snap.choices.filter((choice) => choice.stance === "broker").length;
    this.text(
      640,
      248,
      `Choices ${snap.choices.length}   Aid ${aid}   Raid ${crime}   Broker ${broker}   Rumors ${rumors.length}`,
      FONT.body,
      "#8ef7ff",
    );

    ISLANDS.forEach((island, index) => {
      const claimed = snap.claimedIslandIds.includes(island.id);
      const discovered = snap.discoveredIslandIds.includes(island.id);
      const badge = claimed ? "CLAIMED" : discovered ? "SIGHTED" : "UNCHARTED";
      const y = 292 + index * 40;
      this.text(260, y, `TIER ${island.tier}  ${island.name.toUpperCase()}`, FONT.body, "#fae18c", 0);
      this.text(860, y, badge, "16px", claimed ? "#6ef7ff" : "#f8fafc", 0);
    });

    const heat = heatModifiers(snap.heat);
    this.text(
      640,
      555,
      `ARMADA HEAT ${snap.heat}/3   patrols ${Math.round(heat.patrolDensity * 100)}%   bounty ${Math.round(heat.bountyHunterChance * 100)}%   repairs ${heat.repairFee}g`,
      "16px",
      "#ffb0b8",
    );
    this.button(500, 600, 280, 52, "CLOSE", () => {
      runtime.overlay = "none";
    }, "slate");
  }

  private drawDialogue(): void {
    const dialogue = runtime.dialogue;
    if (!dialogue) return;
    this.track(drawPixelPanel(this.scene, 160, 400, 960, 290, 1200, { bg: 0x0b1628, border: 0xf2c962 }));
    this.track(
      this.scene.add.image(240, 490, dialogue.portraitKey).setScale(3).setDepth(1222).setScrollFactor(0),
    );
    this.text(320, 440, `${dialogue.speaker}  [${dialogue.role}]`, FONT.body, "#fae18c", 0);
    this.text(320, 500, dialogue.text, FONT.body, "#eef5fc", 0);
    this.button(1008, 412, 96, 44, "CLOSE", () => {
      runtime.overlay = "none";
      runtime.dialogue = null;
    }, "gold");
    if (dialogue.loreOnly) {
      this.button(500, 575, 280, 72, "CLOSE", () => {
        runtime.overlay = "none";
        runtime.dialogue = null;
      }, "gold");
      return;
    }
    if (dialogue.optionC) {
      const options = [
        { option: dialogue.optionA, variant: "teal" as const },
        { option: dialogue.optionB, variant: "crimson" as const },
        { option: dialogue.optionC, variant: "gold" as const },
      ];
      options.forEach(({ option, variant }, i) => {
        this.button(180 + i * 312, 575, 296, 80, option.title, () => {
          runtime.debugActions.choose?.(option.id);
        }, variant, option.meta, "16px");
      });
      return;
    }
    this.button(190, 575, 430, 80, dialogue.optionA.title, () => {
      runtime.debugActions.choose?.(dialogue.optionA.id);
    }, "teal", dialogue.optionA.meta);
    this.button(650, 575, 430, 80, dialogue.optionB.title, () => {
      runtime.debugActions.choose?.(dialogue.optionB.id);
    }, "crimson", dialogue.optionB.meta);
  }

  private drawClaimed(): void {
    const claimed = runtime.claimed;
    if (!claimed) return;
    const island = getIsland(claimed.islandId);
    const boss = getBoss(claimed.bossId);
    const snap = runtime.requireSession().snapshot;
    this.track(drawPixelPanel(this.scene, 200, 48, 880, 624, 1200, { border: 0xf2c962 }));
    this.text(640, 100, `ISLAND CLAIMED — ${island.name.toUpperCase()}`, FONT.heading, "#fae18c");
    this.text(640, 146, `${snap.claimedIslandIds.length} / 6 ARCHIPELAGO ISLANDS UNDER YOUR PENNANT`, FONT.body, "#6ef7ff");
    this.text(640, 190, `${boss.name} has fallen. The quay answers to your pennant.`, FONT.body, "#eef5fc");
    if (claimed.artId) {
      const def = ECHO_ARTS[claimed.artId];
      this.track(this.scene.add.image(640, 260, echoSigil(claimed.artId)).setScale(3).setDepth(1222).setScrollFactor(0));
      this.text(640, 316, `ECHO ART UNLOCKED — ${def.name.toUpperCase()}`, FONT.body, "#8ef7ff");
      this.text(640, 350, def.sea.description, FONT.body, "#dce8f5");
      this.button(360, 384, 240, 52, "EQUIP", () => {
        runtime.requireSession().socketEchoArt(claimed.artId!, 0);
      }, "gold");
    }
    this.text(640, 470, `Reward ${boss.rewards.gold}g    Heat ${snap.heat}/3    Purse ${snap.gold}g`, FONT.body, "#fae18c");
    this.button(500, 540, 280, 56, "RETURN TO SHIP", () => {
      runtime.overlay = "none";
      runtime.debugActions.setSail?.();
    }, "teal");
  }

  private drawDefeat(): void {
    const kind = runtime.defeatKind;
    this.track(drawPixelPanel(this.scene, 220, 120, 840, 470, 1200, { border: 0xd93848 }));
    if (kind === "sea") {
      this.text(640, 190, "SHIPWRECKED", "42px", "#ff8a95");
      this.text(640, 260, "The Wake takes a hull, never a claimed island or a woken Echo Art.", FONT.body, "#f8fafc");
      this.text(
        640,
        320,
        `Salvage fee ${runtime.lastSalvageFee}g   ·   Safe dock ${getIsland(runtime.lastSalvageDock).name}`,
        FONT.body,
        "#fde047",
      );
      this.button(470, 400, 340, 72, "SAIL AGAIN", () => {
        runtime.overlay = "none";
        // A moment of safety to sail clear, as RETRY gives on islands. (The sea advances
        // the session clock twice per frame, so this is about 1.5 s.)
        runtime.requireSession().grantInvulnerability(3000);
        runtime.debugActions.setSail?.();
      }, "gold");
      return;
    }
    this.text(640, 190, "DEFEATED", "42px", "#ff8a95");
    this.text(
      640,
      270,
      kind === "boss" ? "The boss is back on its feet at full strength. Retry the fight." : "The marines drove you back. Retry from the quay.",
      FONT.body,
      "#f8fafc",
    );
    this.button(470, 400, 340, 72, "RETRY", () => {
      runtime.overlay = "none";
      runtime.debugActions.retryDefeat?.();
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
    this.track(drawPixelPanel(this.scene, 180, 48, 920, 624, 1200, { border: 0xf2c962 }));
    this.text(640, 110, titles[ending], FONT.title, "#fae18c");
    this.text(640, 168, "Admiral Veyra's pennant is down. The Shattered Wake chooses a captain.", FONT.body, "#eef5fc");
    this.text(
      640,
      290,
      `Islands claimed ${snap.claimedIslandIds.length}/6\nGold ${snap.gold}g\nHeat ${snap.heat}/3\nRumors ${snap.rumors.collectedIds.length}\nPlaytime ${Math.round(snap.playtimeMs / 1000)}s`,
      FONT.body,
      "#8ef7ff",
    );
    this.button(260, 520, 320, 60, "KEEP EXPLORING", () => {
      runtime.overlay = "none";
      runtime.debugActions.setSail?.();
    }, "teal");
    this.button(700, 500, 320, 56, "NEW VOYAGE", () => {
      runtime.overlay = "none";
      runtime.debugActions.newVoyage?.();
    }, "gold");
    this.button(700, 568, 320, 52, "RETURN TO TITLE", () => {
      runtime.overlay = "none";
      runtime.debugActions.returnToTitle?.();
    }, "slate");
  }
}
