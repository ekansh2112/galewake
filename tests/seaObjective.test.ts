import { describe, expect, it } from "vitest";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";
import { cardinalFromBearing, readSeaObjective } from "../src/core/seaObjective";
import { dockPoint, getIsland } from "../src/core/worldData";

describe("sea objective", () => {
  it("maps bearings onto eight calm cardinal labels", () => {
    expect(cardinalFromBearing(0)).toBe("E");
    expect(cardinalFromBearing(Math.PI / 2)).toBe("S");
    expect(cardinalFromBearing(Math.PI)).toBe("W");
    expect(cardinalFromBearing(-Math.PI / 2)).toBe("N");
  });

  it("starts the voyage pointing at Lantern Quay and switches after the harbor is claimed", () => {
    const session = new GameSession(new SaveStore(new MemoryAdapter()), 4);
    const start = session.startNewVoyage(10);
    const ship = { x: getIsland("lantern-quay").position.x + 80, y: getIsland("lantern-quay").position.y + 210 };
    const opening = readSeaObjective(start, ship);
    expect(opening.islandId).toBe("lantern-quay");
    expect(opening.banner).toMatch(/OBJECTIVE: Sail .+ to Lantern Quay/);
    expect(opening.dockReady).toBe(false);

    const docked = readSeaObjective(start, dockPoint(getIsland("lantern-quay")));
    expect(docked.dockReady).toBe(true);
    expect(docked.banner).toMatch(/Lantern Quay ahead — tap DOCK to land/);

    for (let i = 0; i < 80; i += 1) {
      if (session.strikeBoss("harbor-reeve").defeated) break;
    }
    const next = readSeaObjective(session.snapshot, ship);
    expect(next.islandId).toBe("cinder-shoals");
    expect(next.banner).toMatch(/OBJECTIVE: Sail .+ to Cinder Shoals/);
  });
});
