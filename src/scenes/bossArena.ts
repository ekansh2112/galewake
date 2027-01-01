import Phaser from "phaser";
import type { IslandId } from "../core/types";
import { getIsland } from "../core/worldData";
import { BLOB_KEY, GLOW_KEY, ensureDepthArt } from "../ui/depth25";

const WORLD = "world";
const SEA = "sea";
/** The arena floor, as the boss scene has always used it. */
export const FLOOR = { x: 140, y: 108, w: 1000, h: 520 } as const;
const CLIFF = 64;
const WALL = 44;
/** How far the floor's rim crumbles in at the final phase. */
export const CRUMBLE = 44;

interface ArenaLook {
  /** The deep colour far below the arena; null shows the open sea. */
  deep: number | null;
  /** Tint of what glints down there: waves, lava, marsh light. */
  below: number;
  /** Glow colour of the arena's lamps. */
  lamp: number;
  /** What lies at the cliff's foot: surf, lava or mist. */
  foot: "surf" | "lava" | "mist";
}

const LOOKS: Record<IslandId, ArenaLook> = {
  "lantern-quay": { deep: null, below: 0xffffff, lamp: 0xffc860, foot: "surf" },
  "cinder-shoals": { deep: 0x3a0c06, below: 0xff6a2a, lamp: 0xff7a2e, foot: "lava" },
  bellmarket: { deep: null, below: 0xd8fff0, lamp: 0xffd34d, foot: "surf" },
  glassreef: { deep: null, below: 0xc8fbff, lamp: 0x6ef2ff, foot: "surf" },
  "mirelight-mangrove": { deep: 0x0a1a10, below: 0x5aff9a, lamp: 0x7dff9a, foot: "mist" },
  "iron-spire": { deep: 0x0c0812, below: 0xff4a5a, lamp: 0xff4a5a, foot: "mist" },
};

/**
 * The boss arena as a raised stone platform: water (or lava) far below that drifts at its
 * own pace, a cliff under the front edge, a back wall, lamps at the corners and shadows
 * under the fighters. It changes with the fight: at phase 2 the cliff sheds rubble and the
 * lamps burn red; at the final phase the floor's rim falls away and the fight closes in.
 */
export class BossArena {
  private readonly below: Phaser.GameObjects.TileSprite;
  private readonly glint: Phaser.GameObjects.TileSprite;
  private readonly lamps: Phaser.GameObjects.Image[] = [];
  private readonly look: ArenaLook;
  private readonly playerShadow: Phaser.GameObjects.Image;
  private readonly bossShadow: Phaser.GameObjects.Image;
  private readonly cracks: Phaser.GameObjects.Graphics;
  private readonly rim: Phaser.GameObjects.Graphics;
  private phase = 0;
  private inset = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    islandId: IslandId,
    border: number,
  ) {
    ensureDepthArt(scene);
    this.look = LOOKS[islandId];
    const biome = getIsland(islandId).biome;
    const { width, height } = scene.scale;
    // Far below: the sea (tinted to lava or murk) scrolls slower than the arena; it's a long way down.
    // Lava and murk are a deep colour with their own light glinting in it; the rest is the open sea.
    this.below = scene.add.tileSprite(0, 0, width, height, SEA, "ocean").setOrigin(0).setTileScale(3).setTint(this.look.below).setDepth(-20);
    this.glint = scene.add.tileSprite(0, 0, width, height, SEA, "ocean_glint").setOrigin(0).setTileScale(3).setAlpha(0.4).setDepth(-19);
    if (this.look.deep !== null) {
      this.below.setVisible(false);
      scene.add.rectangle(0, 0, width, height, this.look.deep, 1).setOrigin(0).setDepth(-20);
      this.glint.setTint(this.look.below).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5);
    }
    scene.add.rectangle(0, 0, width, height, 0x050814, 0.3).setOrigin(0).setDepth(-18);

    const tile = `${biome}/path15`;
    const { x, y, w, h } = FLOOR;
    // Back wall: a band of darker stone behind the floor, with a lit lip along its top.
    scene.add.tileSprite(x, y - WALL, w, WALL, WORLD, tile).setOrigin(0).setTileScale(3).setTint(0x5c5c6c).setDepth(-2);
    scene.add.rectangle(x, y - WALL, w, 6, 0xffffff, 0.18).setOrigin(0).setDepth(-2);
    // The floor itself.
    scene.add.tileSprite(x, y, w, h, WORLD, tile).setOrigin(0).setTileScale(3).setDepth(-1);
    // Cliff under the front edge: rows of stone, darker the further down, then what's at its foot.
    for (let k = 0; k < 3; k += 1) {
      const v = 150 - k * 34;
      scene.add
        .tileSprite(x, y + h + (k * CLIFF) / 3, w, CLIFF / 3, WORLD, tile)
        .setOrigin(0)
        .setTileScale(3, 1.4)
        .setTint(Phaser.Display.Color.GetColor(v, v * 0.88, v * 0.8))
        .setDepth(-3);
    }
    // Side faces, in shadow.
    scene.add.rectangle(x - 10, y - WALL, 10, h + WALL + CLIFF, 0x0a0c16, 0.55).setOrigin(0).setDepth(-3);
    scene.add.rectangle(x + w, y - WALL, 10, h + WALL + CLIFF, 0x0a0c16, 0.55).setOrigin(0).setDepth(-3);
    const foot = scene.add.graphics().setDepth(-4);
    if (this.look.foot === "surf") {
      for (let fx = x - 10; fx < x + w + 10; fx += 24) {
        foot.fillStyle(0xe9fbff, 0.75);
        foot.fillRect(fx, y + h + CLIFF + ((fx / 24) % 2) * 3, 16, 5);
      }
    } else {
      foot.fillStyle(this.look.below, this.look.foot === "lava" ? 0.55 : 0.3);
      foot.fillRect(x - 10, y + h + CLIFF - 4, w + 20, 14);
    }
    const g = scene.add.graphics().setDepth(0);
    g.lineStyle(4, border, 0.9);
    g.strokeRect(x, y, w, h);

    this.cracks = scene.add.graphics().setDepth(1);
    this.rim = scene.add.graphics().setDepth(2);

    // Lamps along the back wall (the front corners are under the touch controls).
    for (const lx of [x + 60, x + w * 0.36, x + w * 0.64, x + w - 60]) {
      const ly = y - 4;
      scene.add.image(lx + 8, ly, BLOB_KEY).setScale(0.9, 0.5).setAlpha(0.3).setDepth(ly / 100);
      scene.add.image(lx, ly, WORLD, "lantern").setOrigin(0.5, 1).setScale(3).setDepth(10 + ly / 100);
      this.lamps.push(
        scene.add.image(lx, ly - 78, GLOW_KEY).setBlendMode(Phaser.BlendModes.ADD).setTint(this.look.lamp).setScale(2.6).setAlpha(0.6).setDepth(30),
      );
    }
    this.playerShadow = scene.add.image(0, 0, BLOB_KEY).setScale(1.4, 0.8).setAlpha(0.3).setDepth(3);
    this.bossShadow = scene.add.image(0, 0, BLOB_KEY).setScale(3.2, 1.6).setAlpha(0.32).setDepth(3);
  }

  /** Walkable bounds for the captain's centre; they close in when the rim falls away. */
  bounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    const i = this.inset;
    return { minX: 170 + i, maxX: 1110 - i, minY: 140 + i, maxY: 600 - i };
  }

  /** Bounds for the boss's centre, which is bigger, so it keeps further from the rim. */
  bossBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    const i = this.inset;
    return { minX: 220 + i, maxX: 1060 - i, minY: 180 + i, maxY: 560 - i };
  }

  get phaseShown(): number {
    return this.phase;
  }

  update(timeMs: number, player: { x: number; y: number }, boss: { x: number; y: number; visible: boolean }, phase: number): void {
    const t = timeMs / 1000;
    this.below.setTilePosition(t * 6, t * 2);
    this.glint.setTilePosition(-t * 10, t * 4);
    this.lamps.forEach((lamp, k) => lamp.setAlpha(0.5 + Math.sin(t * 3 + k) * 0.1 + this.phase * 0.12));
    this.playerShadow.setPosition(player.x + 4, player.y + 46);
    this.bossShadow.setPosition(boss.x + 6, boss.y + 62).setVisible(boss.visible);
    if (phase > this.phase) this.advance(phase);
  }

  private advance(phase: number): void {
    const scene = this.scene;
    while (this.phase < phase) {
      this.phase += 1;
      scene.cameras.main.shake(380, 0.008);
      if (this.phase === 1) this.breakFloor();
      if (this.phase >= 2) this.crumbleRim();
    }
    const red = this.phase >= 2 ? 0xff3a3a : 0xff8a3a;
    for (const lamp of this.lamps) lamp.setTint(red);
  }

  /** Phase 2: the floor cracks and the cliff sheds rubble into the water below. */
  private breakFloor(): void {
    const { x, y, w, h } = FLOOR;
    const rand = new Phaser.Math.RandomDataGenerator(["arena-cracks"]);
    this.cracks.lineStyle(3, 0x14101c, 0.7);
    for (let i = 0; i < 7; i += 1) {
      let cx = rand.between(x + 80, x + w - 80);
      let cy = rand.between(y + 60, y + h - 60);
      this.cracks.beginPath();
      this.cracks.moveTo(cx, cy);
      for (let s = 0; s < 4; s += 1) {
        cx += rand.between(-40, 40);
        cy += rand.between(-26, 26);
        this.cracks.lineTo(cx, cy);
      }
      this.cracks.strokePath();
    }
    this.rubble(10, y + h + 10);
  }

  /** Final phase: the floor's rim falls away, so the fight closes in. */
  private crumbleRim(): void {
    const { x, y, w, h } = FLOOR;
    this.inset = CRUMBLE;
    const rand = new Phaser.Math.RandomDataGenerator(["arena-rim"]);
    this.rim.fillStyle(0x07090f, 0.92);
    // Jagged bites out of all four edges, drawn as a dark gap over the floor.
    for (let bx = x; bx < x + w; bx += 40) {
      this.rim.fillRect(bx, y, 40, CRUMBLE - 6 + rand.between(0, 12));
      this.rim.fillRect(bx, y + h - CRUMBLE - rand.between(0, 12) + 6, 40, CRUMBLE + 6);
    }
    for (let by = y; by < y + h; by += 40) {
      this.rim.fillRect(x, by, CRUMBLE - 6 + rand.between(0, 12), 40);
      this.rim.fillRect(x + w - CRUMBLE - rand.between(0, 12) + 6, by, CRUMBLE + 6, 40);
    }
    this.rim.lineStyle(3, 0x8a7a68, 0.8);
    this.rim.strokeRect(x + CRUMBLE, y + CRUMBLE, w - CRUMBLE * 2, h - CRUMBLE * 2);
    this.rubble(16, y + h - CRUMBLE);
  }

  private rubble(count: number, fromY: number): void {
    const scene = this.scene;
    for (let i = 0; i < count; i += 1) {
      const rx = FLOOR.x + 40 + Math.random() * (FLOOR.w - 80);
      const rock = scene.add.image(rx, fromY, WORLD, "rock").setScale(1.5 + Math.random()).setDepth(-3).setTint(0x8a7a6a);
      scene.tweens.add({
        targets: rock,
        y: fromY + 120 + Math.random() * 60,
        angle: Math.random() * 360,
        alpha: 0,
        duration: 900 + Math.random() * 500,
        delay: Math.random() * 300,
        ease: "Quad.easeIn",
        onComplete: () => rock.destroy(),
      });
    }
  }
}
