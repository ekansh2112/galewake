import type { FogSnapshot, IslandDef, IslandId, Vec2 } from "./types";
import { FOG_GRID_SIZE, WORLD_HEIGHT, WORLD_WIDTH } from "./types";
import { ISLANDS } from "./worldData";

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function encodeBase64(bytes: Uint8Array): string {
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const triple = (a << 16) | (b << 8) | c;
    output += BASE64_ALPHABET[(triple >> 18) & 63];
    output += BASE64_ALPHABET[(triple >> 12) & 63];
    output += i + 1 < bytes.length ? BASE64_ALPHABET[(triple >> 6) & 63] : "=";
    output += i + 2 < bytes.length ? BASE64_ALPHABET[triple & 63] : "=";
  }
  return output;
}

export function decodeBase64(value: string): Uint8Array {
  const clean = value.replace(/[^A-Za-z0-9+/=]/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  const length = (clean.length * 3) / 4 - padding;
  const bytes = new Uint8Array(length);
  let byteIndex = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (sextet(clean[i]) << 18) |
      (sextet(clean[i + 1]) << 12) |
      (sextet(clean[i + 2]) << 6) |
      sextet(clean[i + 3]);
    if (byteIndex < length) bytes[byteIndex++] = (n >> 16) & 255;
    if (byteIndex < length) bytes[byteIndex++] = (n >> 8) & 255;
    if (byteIndex < length) bytes[byteIndex++] = n & 255;
  }
  return bytes;
}

export class FogOfWar {
  readonly gridSize: number;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly cells: Uint8Array;

  constructor(
    gridSize = FOG_GRID_SIZE,
    worldWidth = WORLD_WIDTH,
    worldHeight = WORLD_HEIGHT,
    cells?: Uint8Array,
  ) {
    this.gridSize = gridSize;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    const expected = gridSize * gridSize;
    if (cells) {
      if (cells.length !== expected) {
        throw new Error(
          `Fog grid length ${cells.length} does not match ${expected}`,
        );
      }
      this.cells = cells;
    } else {
      this.cells = new Uint8Array(expected);
    }
  }

  get cellWidth(): number {
    return this.worldWidth / this.gridSize;
  }

  get cellHeight(): number {
    return this.worldHeight / this.gridSize;
  }

  index(cx: number, cy: number): number {
    return cy * this.gridSize + cx;
  }

  worldToCell(position: Vec2): { cx: number; cy: number } {
    const cx = clamp(
      Math.floor(position.x / this.cellWidth),
      0,
      this.gridSize - 1,
    );
    const cy = clamp(
      Math.floor(position.y / this.cellHeight),
      0,
      this.gridSize - 1,
    );
    return { cx, cy };
  }

  cellCenter(cx: number, cy: number): Vec2 {
    return {
      x: (cx + 0.5) * this.cellWidth,
      y: (cy + 0.5) * this.cellHeight,
    };
  }

  isRevealedCell(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.gridSize || cy >= this.gridSize) {
      return false;
    }
    return (this.cells[this.index(cx, cy)] ?? 0) > 0;
  }

  isRevealedAt(position: Vec2): boolean {
    const { cx, cy } = this.worldToCell(position);
    return this.isRevealedCell(cx, cy);
  }

  revealCell(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.gridSize || cy >= this.gridSize) {
      return false;
    }
    const i = this.index(cx, cy);
    if ((this.cells[i] ?? 0) > 0) {
      return false;
    }
    this.cells[i] = 1;
    return true;
  }

  /** Reveal every cell whose center lies within `radius` of `position`. */
  revealRadius(position: Vec2, radius: number): number {
    const minCx = clamp(
      Math.floor((position.x - radius) / this.cellWidth),
      0,
      this.gridSize - 1,
    );
    const maxCx = clamp(
      Math.floor((position.x + radius) / this.cellWidth),
      0,
      this.gridSize - 1,
    );
    const minCy = clamp(
      Math.floor((position.y - radius) / this.cellHeight),
      0,
      this.gridSize - 1,
    );
    const maxCy = clamp(
      Math.floor((position.y + radius) / this.cellHeight),
      0,
      this.gridSize - 1,
    );
    const radiusSq = radius * radius;
    let revealed = 0;
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const center = this.cellCenter(cx, cy);
        const dx = center.x - position.x;
        const dy = center.y - position.y;
        if (dx * dx + dy * dy <= radiusSq && this.revealCell(cx, cy)) {
          revealed += 1;
        }
      }
    }
    return revealed;
  }

  revealedCount(): number {
    let count = 0;
    for (let i = 0; i < this.cells.length; i += 1) {
      if ((this.cells[i] ?? 0) > 0) count += 1;
    }
    return count;
  }

  explorationPercent(): number {
    return (this.revealedCount() / this.cells.length) * 100;
  }

  isIslandDiscovered(island: IslandDef): boolean {
    if (this.isRevealedAt(island.position)) {
      return true;
    }
    const samples = 8;
    for (let i = 0; i < samples; i += 1) {
      const angle = (Math.PI * 2 * i) / samples;
      const point = {
        x: island.position.x + Math.cos(angle) * island.radius * 0.6,
        y: island.position.y + Math.sin(angle) * island.radius * 0.6,
      };
      if (this.isRevealedAt(point)) {
        return true;
      }
    }
    return false;
  }

  discoveredIslandIds(islands: IslandDef[] = ISLANDS): IslandId[] {
    return islands
      .filter((island) => this.isIslandDiscovered(island))
      .map((island) => island.id);
  }

  serialize(): FogSnapshot {
    return {
      gridSize: this.gridSize,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      cellsBase64: encodeBase64(this.cells),
    };
  }

  static deserialize(snapshot: FogSnapshot): FogOfWar {
    const cells = decodeBase64(snapshot.cellsBase64);
    return new FogOfWar(
      snapshot.gridSize,
      snapshot.worldWidth,
      snapshot.worldHeight,
      cells,
    );
  }

  clone(): FogOfWar {
    return new FogOfWar(
      this.gridSize,
      this.worldWidth,
      this.worldHeight,
      new Uint8Array(this.cells),
    );
  }
}

function sextet(char: string | undefined): number {
  if (!char || char === "=") return 0;
  const index = BASE64_ALPHABET.indexOf(char);
  return index < 0 ? 0 : index;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
