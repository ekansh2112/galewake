import Phaser from "phaser";
import { generateCustomTextures } from "./textures";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  create(): void {
    generateCustomTextures(this);
    const profile = this.registry.get("profile");
    this.scene.start("ocean", { profile });
  }
}
