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
    expect(state.echo.unlocked).toEqual([]);
    expect(state.echo.sockets).toEqual([null, null]);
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
    expect(session.snapshot.echo.sockets[0]).toBe("tempest-blade");
    expect(session.snapshot.claimedDockIds).toContain("lantern-quay");
    const shoals = getIsland("cinder-shoals").position;
    session.moveShip(shoals, 0, 16);
    session.damagePlayer(99);
    const after = session.snapshot;
    expect(after.echo.unlocked).toContain("tempest-blade");
    expect(after.claimedIslandIds).toContain("lantern-quay");
    expect(after.player.hearts).toBe(after.player.maxHearts);
    expect(after.player.dockedIslandId).toBe("lantern-quay");
  });

  it("raises Heat, decays it when unseen, and retries after a downed captain", () => {
    const session = createSession();
    session.startNewVoyage(3500);
    session.raiseHeat(2);
    expect(session.snapshot.heat).toBe(2);
    session.noteHeatSight(false);
    session.tick(10000);
    expect(session.snapshot.heat).toBe(2);
    session.tick(29000);
    expect(session.snapshot.heat).toBe(1);

    session.grantInvulnerability(700);
    expect(session.damagePlayer(99, "down")).toBe(false);
    expect(session.snapshot.player.hearts).toBeGreaterThan(0);
    session.clearInvulnerability();
    session.damagePlayer(99, "down");
    expect(session.snapshot.player.hearts).toBe(0);
    session.retryAfterDefeat();
    expect(session.snapshot.player.hearts).toBe(session.snapshot.player.maxHearts);
  });

  it("claims Lantern Quay and records victory after Harbor Reeve falls", () => {
    const session = createSession();
    session.startNewVoyage(3600);
    session.setBossHp("harbor-reeve", 60);
    expect(session.snapshot.bosses["harbor-reeve"].phaseIndex).toBe(1);
    session.setBossHp("harbor-reeve", 0);
    expect(session.snapshot.bosses["harbor-reeve"].defeated).toBe(true);
    expect(session.snapshot.claimedIslandIds).toContain("lantern-quay");
    expect(session.snapshot.echo.unlocked).toContain("tempest-blade");
    expect(session.snapshot.echo.sockets[0]).toBe("tempest-blade");
  });

  it("keeps Tempest Blade locked until Harbor Reeve is defeated", () => {
    const session = createSession();
    session.startNewVoyage(3700);
    expect(session.snapshot.echo.unlocked).not.toContain("tempest-blade");
    expect(session.canFireEcho("tempest-blade")).toBe(false);
    session.setBossHp("harbor-reeve", 0);
    expect(session.snapshot.echo.unlocked).toContain("tempest-blade");
    expect(session.snapshot.echo.sockets[0]).toBe("tempest-blade");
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
  it("advances the clock once per frame at sea, not twice", () => {
    const session = createSession();
    session.startNewVoyage(3700);
    session.grantInvulnerability(700);
    session.moveShip({ x: 1200, y: 5000 }, 0, 500);
    session.tick(300);
    expect(session.damagePlayer(1)).toBe(false);
    session.tick(500);
    expect(session.damagePlayer(1)).toBe(true);
  });
  it("raises Heat only for crimes the Armada sees, once per fight", () => {
    const session = createSession();
    session.startNewVoyage(3800);
    expect(session.reportCrime("assault", false)).toBe(false);
    expect(session.snapshot.heat).toBe(0);
    expect(session.reportCrime("assault", true)).toBe(true);
    session.tick(2000);
    expect(session.reportCrime("assault", true)).toBe(false);
    expect(session.snapshot.heat).toBe(1);
    expect(session.reportCrime("major", true)).toBe(true);
    expect(session.snapshot.heat).toBe(2);
    session.tick(11000);
    expect(session.reportCrime("assault", true)).toBe(true);
    expect(session.snapshot.heat).toBe(3);
  });

  it("lets the captain pay off or lie low to lose Heat 3", () => {
    const session = createSession();
    session.startNewVoyage(3900);
    session.setHeat(3);
    for (let i = 0; i < 120; i += 1) session.tick(1000);
    expect(session.snapshot.heat).toBe(3);
    session.addGold(500);
    const gold = session.snapshot.gold;
    expect(session.payOffHeat()).toBe(true);
    expect(session.snapshot.heat).toBe(2);
    expect(session.snapshot.gold).toBe(gold - 150);
    expect(session.layLow()).toBe(true);
    expect(session.snapshot.heat).toBe(1);
  });
});
