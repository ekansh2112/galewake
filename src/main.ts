import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene";
import { TitleScene } from "./scenes/TitleScene";
import { SeaScene } from "./scenes/SeaScene";
import { IslandScene } from "./scenes/IslandScene";
import { BossScene } from "./scenes/BossScene";
import { runtime } from "./game/runtime";
import { installA11yBridge } from "./ui/a11yBridge";

async function boot(): Promise<void> {
  await runtime.boot();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game-root",
    width: 1280,
    height: 720,
    backgroundColor: "#07141c",
    // Phaser clamps every frame to 16.7 ms for 120 frames after boot, focus or resume
    // ("panic" cool-down). Below 60 fps that runs the whole game in slow motion for
    // seconds, so turn it off and let frameDeltaMs cap real hitches instead.
    fps: { panicMax: 0 },
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, TitleScene, SeaScene, IslandScene, BossScene],
    input: {
      keyboard: true,
      mouse: true,
      touch: true,
      activePointers: 3,
    },
  });
  (window as unknown as { __galewakeGame?: Phaser.Game }).__galewakeGame = game;
  installA11yBridge();
}

boot().catch((error: unknown) => {
  const root = document.getElementById("game-root");
  if (root) {
    root.textContent = error instanceof Error ? error.message : "Galewake failed to boot";
  }
});
