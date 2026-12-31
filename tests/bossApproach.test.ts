import { describe, expect, it } from "vitest";
import { bossGateState } from "../src/core/bossApproach";
import { GameSession } from "../src/core/gameSession";
import { MemoryAdapter, SaveStore } from "../src/core/saveStore";

function session(): GameSession {
  const s = new GameSession(new SaveStore(new MemoryAdapter()), 7);
  s.startNewVoyage(4000);
  return s;
}

describe("boss approach", () => {
  it("keeps the boss gate shut until all three Wake Sigils are found", () => {
    const s = session();
    expect(bossGateState(s.snapshot, "lantern-quay")).toMatchObject({ open: false, sigils: 0, blockedBy: "sigils" });
    s.collectSigil("lantern-quay", "hidden");
    s.collectSigil("lantern-quay", "hidden");
    s.collectSigil("lantern-quay", "garrison");
    expect(bossGateState(s.snapshot, "lantern-quay")).toMatchObject({ open: false, sigils: 2 });
    expect(s.completeFavour("lantern-quay")).toBe(false);
    s.markFavourItemFound("lantern-quay");
    expect(s.completeFavour("lantern-quay")).toBe(true);
    expect(bossGateState(s.snapshot, "lantern-quay")).toMatchObject({ open: true, sigils: 3, blockedBy: null });
    // Sigils on one island don't open another island's gate.
    expect(bossGateState(s.snapshot, "cinder-shoals").open).toBe(false);
  });

  it("seals Iron Spire until three other bosses fall, even with its sigils", () => {
    const s = session();
    for (const source of ["favour", "garrison", "hidden"] as const) s.collectSigil("iron-spire", source);
    expect(bossGateState(s.snapshot, "iron-spire")).toMatchObject({ open: false, blockedBy: "claims", claims: 0 });
    s.setBossHp("harbor-reeve", 0);
    s.setBossHp("kiln-colossus", 0);
    s.setBossHp("bellwarden", 0);
    expect(bossGateState(s.snapshot, "iron-spire")).toMatchObject({ open: true, claims: 3 });
  });

  it("leaves a claimed island's gate open", () => {
    const s = session();
    s.setBossHp("harbor-reeve", 0);
    expect(bossGateState(s.snapshot, "lantern-quay").open).toBe(true);
  });
});
