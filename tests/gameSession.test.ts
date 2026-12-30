import { describe, expect, it } from "vitest";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";
import { getIsland } from "../src/core/worldData";

function createSession(): GameSession {
  return new GameSession(new SaveStore(new MemoryAdapter()), 7);
}

describe("gameSession", () => {
  it("starts a voyage at Lantern Quay and emits discovery events", () => {
    const session = createSession();
    const events: string[] = [];
    session.on("voyage:started", () => events.push("started"));
    session.on("island:discovered", ({ islandId }) => events.push(islandId));
    const state = session.startNewVoyage(1000);
    expect(state.player.dockedIslandId).toBe("lantern-quay");
    expect(state.echo.unlocked).toContain("tempest-blade");
    expect(state.echo.sockets[0]).toBe("tempest-blade");
    expect(state.discoveredIslandIds).toContain("lantern-quay");
    expect(events).toContain("started");
    expect(session.fogOfWar.explorationPercent()).toBeGreaterThan(0);
  });

  it("saves, continues, and resets a voyage", async () => {
    const adapter = new MemoryAdapter();
    const store = new SaveStore(adapter);
    const session = new GameSession(store, 3);
    session.startNewVoyage(2000);
    session.resolveChoice("lq-rebuild", "smuggle");
    await session.autosave();

    const next = new GameSession(store, 3);
    const continued = await next.continueVoyage();
    expect(continued.gold).toBe(session.snapshot.gold);
    expect(continued.heat).toBe(1);

    await next.resetVoyage();
    expect(next.snapshot.heat).toBe(0);
    expect(next.snapshot.gold).toBe(120);
  });

  it("defeats a boss, unlocks an Echo Art, claims the dock, and keeps them after salvage", () => {
    const session = createSession();
    session.startNewVoyage(3000);
    let defeated = false;
    session.on("boss:defeated", () => {
      defeated = true;
    });
    for (let i = 0; i < 80; i += 1) {
      const result = session.strikeBoss("harbor-reeve");
      if (result.defeated) break;
    }
    expect(defeated).toBe(true);
    expect(session.snapshot.echo.unlocked).toContain("tempest-blade");
    expect(session.snapshot.claimedDockIds).toContain("lantern-quay");

    session.socketEchoArt("tempest-blade", 0);
    const shoals = getIsland("cinder-shoals").position;
    session.moveShip(shoals, 0, 16);
    session.damagePlayer(99);
    const after = session.snapshot;
    expect(after.echo.unlocked).toContain("tempest-blade");
    expect(after.claimedIslandIds).toContain("lantern-quay");
    expect(after.player.hearts).toBe(after.player.maxHearts);
    expect(after.player.dockedIslandId).toBe("lantern-quay");
  });

  it("resolves an ending after Admiral Veyra is defeated", () => {
    const session = createSession();
    session.startNewVoyage(4000);
    session.resolveChoice("lq-rebuild", "aid");
    session.resolveChoice("cs-kilnworkers", "aid");
    for (let i = 0; i < 200; i += 1) {
      const result = session.strikeBoss("admiral-veyra");
      if (result.defeated) break;
    }
    expect(session.snapshot.admiralDefeated).toBe(true);
    expect(session.resolveEndingIfReady()).toBe("liberator");
  });
});
