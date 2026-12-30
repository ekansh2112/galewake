import Phaser from "phaser";
import { registerV7PixelAssets } from "../v7/pixelArtAssets";
import { registerExtraPixelSprites } from "../v7/extraSprites";
import { registerIslandSprites } from "../v7/islandSprites";
import { registerSeaMistTextures } from "../ui/seaMist";
import { runtime } from "../game/runtime";
import { loadPartyAssets } from "../ui/partyKit";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    loadPartyAssets(this);
    this.load.spritesheet("tiny_town", "assets/pixel/tiny_town.png", {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.load.spritesheet("tiny_battle", "assets/pixel/tiny_battle.png", {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.load.spritesheet("tiny_dungeon", "assets/pixel/tiny_dungeon.png", {
      frameWidth: 16,
      frameHeight: 16,
    });
  }

  create(): void {
    registerV7PixelAssets(this);
    registerExtraPixelSprites(this);
    registerIslandSprites(this);
    registerSeaMistTextures(this);
    runtime.sceneKey = "boot";
    runtime.publishDebug();
    this.scene.start("title");
  }
}
