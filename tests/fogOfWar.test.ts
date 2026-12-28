import { describe, expect, it } from "vitest";
import { FogOfWar, decodeBase64, encodeBase64 } from "../src/core/fogOfWar";
import { getIsland } from "../src/core/worldData";
import { FOG_GRID_SIZE } from "../src/core/types";

describe("fogOfWar", () => {
  it("starts fully fogged and reveals a vision radius", () => {
    const fog = new FogOfWar();
    expect(fog.gridSize).toBe(FOG_GRID_SIZE);
    expect(fog.explorationPercent()).toBe(0);
    const revealed = fog.revealRadius({ x: 1180, y: 4920 }, 180);
    expect(revealed).toBeGreaterThan(0);
    expect(fog.explorationPercent()).toBeGreaterThan(0);
    expect(fog.isRevealedAt({ x: 1180, y: 4920 })).toBe(true);
    expect(fog.isRevealedAt({ x: 20, y: 20 })).toBe(false);
  });

  it("discovers an island once nearby cells are revealed", () => {
    const fog = new FogOfWar();
    const quay = getIsland("lantern-quay");
    expect(fog.isIslandDiscovered(quay)).toBe(false);
    fog.revealRadius(quay.position, 200);
    expect(fog.isIslandDiscovered(quay)).toBe(true);
    expect(fog.discoveredIslandIds()).toContain("lantern-quay");
    expect(fog.discoveredIslandIds()).not.toContain("iron-spire");
  });

  it("round-trips through base64 serialization", () => {
    const fog = new FogOfWar();
    fog.revealRadius({ x: 3200, y: 3200 }, 250);
    const snapshot = fog.serialize();
    const restored = FogOfWar.deserialize(snapshot);
    expect(restored.revealedCount()).toBe(fog.revealedCount());
    expect(restored.explorationPercent()).toBeCloseTo(fog.explorationPercent());
    expect(encodeBase64(decodeBase64(snapshot.cellsBase64))).toBe(snapshot.cellsBase64);
  });

  it("does not double-count already revealed cells", () => {
    const fog = new FogOfWar(16, 640, 640);
    const first = fog.revealRadius({ x: 320, y: 320 }, 80);
    const second = fog.revealRadius({ x: 320, y: 320 }, 80);
    expect(first).toBeGreaterThan(0);
    expect(second).toBe(0);
  });
});
