import { describe, expect, it } from "vitest";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";

describe("boss retry", () => {
  it("brings the boss back to full HP and phase 1 after the captain falls", () => {
    const session = new GameSession(new SaveStore(new MemoryAdapter()), 7);
    session.startNewVoyage(1000);
    const full = session.snapshot.bosses["harbor-reeve"].maxHp;
    session.setBossHp("harbor-reeve", Math.round(full * 0.2));
    expect(session.snapshot.bosses["harbor-reeve"].phaseIndex).toBeGreaterThan(0);
    session.resetBossFight("harbor-reeve");
    session.retryAfterDefeat();
    expect(session.snapshot.bosses["harbor-reeve"].hp).toBe(full);
    expect(session.snapshot.bosses["harbor-reeve"].phaseIndex).toBe(0);
  });

  it("leaves a beaten boss beaten", () => {
    const session = new GameSession(new SaveStore(new MemoryAdapter()), 7);
    session.startNewVoyage(1000);
    session.setBossHp("harbor-reeve", 0);
    session.resetBossFight("harbor-reeve");
    expect(session.snapshot.bosses["harbor-reeve"].defeated).toBe(true);
  });
});
