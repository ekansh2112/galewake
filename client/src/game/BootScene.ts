import Phaser from "phaser";
import { generateCustomTextures } from "./textures";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("boot");
  }

  preload(): void {
    const ships = [
      "ship1",
      "ship2",
      "ship5",
      "ship8",
      "ship13",
      "ship17",
      "ship21",
      "ship24",
    ];
    for (const ship of ships) {
      this.load.image(ship, `./assets/kenney/pirate/ships/${ship}.png`);
    }
    for (const tile of [16, 32, 33, 49, 50, 51, 60, 70, 71, 72, 81, 82]) {
      const id = String(tile).padStart(2, "0");
      this.load.image(`tile${id}`, `./assets/kenney/pirate/tiles/tile_${id}.png`);
    }
    this.load.image("palm", "./assets/kenney/pirate/tiles/tile_71.png");
    this.load.image("cannon", "./assets/kenney/pirate/parts/cannon.png");
    this.load.image("flag", "./assets/kenney/pirate/parts/flag_1.png");
    this.load.image("smoke1", "./assets/kenney/particles/smoke_04.png");
    this.load.image("smoke2", "./assets/kenney/particles/smoke_07.png");
    this.load.image("spark", "./assets/kenney/particles/spark_04.png");
    this.load.image("light", "./assets/kenney/particles/light_02.png");
    this.load.image("star", "./assets/kenney/particles/star_04.png");
  }

  create(): void {
    generateCustomTextures(this);
    const profile = this.registry.get("profile");
    this.scene.start("ocean", { profile });
  }
}
