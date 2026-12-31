import { expect, test, type Page } from "@playwright/test";
import { ISLANDS, TOUCH, collectErrors, debug, dockIsland, shot, startVoyage, tapGame } from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

// Dec 31 2026 gameplay pass: bigger islands, the Wake Sigil boss gate, and Heat that
// depends on being seen. Saves review screenshots to the artifacts folder.

async function placeAt(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(([px, py]) => window.__galewake?.placeAt(px!, py!), [x, y]);
  await page.waitForTimeout(250);
}

test.describe("gameplay pass", () => {
  test("Lantern Quay: big map, sealed gate, three sigils open the way to the boss", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    const layout = getIslandLayout("lantern-quay");
    let state = await debug(page);
    expect(state.map?.width).toBeGreaterThanOrEqual(3200);
    expect(state.sigils).toBe(0);
    expect(state.gateOpen).toBe(false);
    await shot(page, "review-lq-1-landing.png");

    await placeAt(page, layout.npc.x + 300, layout.npc.y - 140);
    await shot(page, "review-lq-2-town.png");

    // The gate is solid: walking into it from the front does not get the captain through.
    await placeAt(page, layout.bossGate.x, layout.bossGate.y + 80);
    state = await debug(page);
    expect(state.interactTarget).toBe("READ THE GATE");
    await shot(page, "review-lq-3-gate-shut.png");
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1200);
    await page.keyboard.up("KeyW");
    state = await debug(page);
    expect(state.player.y).toBeGreaterThan(layout.gateCollider.y + layout.gateCollider.h);

    // Trial sigil: light every beacon on the headland.
    const trial = layout.trial;
    expect(trial.kind).toBe("beacons");
    for (const point of trial.points) {
      await placeAt(page, point.x, point.y + 40);
      expect((await debug(page)).interactTarget).toBe("LIGHT BEACON");
      await page.evaluate(() => window.__galewake?.trialAction("interact"));
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(1200);
    state = await debug(page);
    expect(state.island?.trialDone).toBe(true);
    expect(state.sigils).toBe(1);
    await shot(page, "review-lq-4-beacons.png");

    // Garrison sigil: locked in the strongbox; lift the key off the lieutenant first.
    await placeAt(page, layout.strongbox.x, layout.strongbox.y + 50);
    expect((await debug(page)).interactTarget).toBe("LOCKED STRONGBOX");
    await page.evaluate(() => window.__galewake?.setHeat(0));
    // Step in right behind the lieutenant, out of his view, and lift the key.
    let lifted = false;
    for (let attempt = 0; attempt < 30 && !lifted; attempt++) {
      lifted = await page.evaluate(() => {
        const lt = window.__GALEWAKE_DEBUG__?.island?.lieutenant as { x: number; y: number; facing: number } | null;
        if (!lt) return false;
        window.__galewake?.placeAt(lt.x - Math.cos(lt.facing) * 48, lt.y - Math.sin(lt.facing) * 48);
        return true;
      });
      await page.waitForTimeout(120);
      if ((await debug(page)).interactTarget === "PICKPOCKET KEY") {
        await page.evaluate(() => window.__galewake?.trialAction("interact"));
      } else lifted = false;
    }
    expect(lifted).toBe(true);
    expect((await debug(page)).island?.keyTaken).toBe(true);
    await placeAt(page, layout.strongbox.x, layout.strongbox.y + 50);
    expect((await debug(page)).interactTarget).toBe("OPEN STRONGBOX");
    await page.evaluate(() => window.__galewake?.trialAction("interact"));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__galewake?.closeOverlay());
    expect((await debug(page)).sigils).toBe(2);
    await shot(page, "review-lq-5-garrison.png");

    // The favour item sits in the first monster den: break the dens to find it.
    expect((await debug(page)).island?.itemShown).toBe(false);
    await page.evaluate(() => window.__galewake?.trialAction("breakDens"));
    await page.waitForTimeout(300);
    expect((await debug(page)).island?.itemShown).toBe(true);

    // Favour: find the item, bring it back.
    await placeAt(page, layout.favourItem.x, layout.favourItem.y);
    await placeAt(page, layout.favourNpc.x, layout.favourNpc.y + 30);
    expect((await debug(page)).interactTarget).toMatch(/^TALK:/);
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__galewake?.closeOverlay());
    state = await debug(page);
    expect(state.sigils).toBe(3);
    expect(state.gateOpen).toBe(true);

    // Through the gate: the boss's guard steps out, and the arena door is inside.
    await placeAt(page, layout.bossGate.x, layout.bossGate.y + 80);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1500);
    await page.keyboard.up("KeyW");
    state = await debug(page);
    expect(state.player.y).toBeLessThan(layout.gateCollider.y);
    await page.waitForTimeout(400);
    await shot(page, "review-lq-6-compound.png");
    await placeAt(page, layout.bossDoor.x, layout.bossDoor.y + 50);
    expect((await debug(page)).interactTarget).toBe("ENTER BOSS");
    expect(errors).toEqual([]);
  });

  test("Heat 0 marines only watch; at Heat 2 a marine who sees the captain gives chase", async ({ page }) => {
    await startVoyage(page);
    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    await page.evaluate(() => window.__galewake?.placeNearGuard());
    await page.waitForTimeout(1200);
    let state = await debug(page);
    expect(state.marinesChasing).toBe(0);
    expect(state.heat).toBe(0);
    await page.evaluate(() => window.__galewake?.setHeat(2));
    await page.evaluate(() => window.__galewake?.placeNearGuard());
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.marinesChasing ?? 0) > 0, undefined, { timeout: 5000 });
    state = await debug(page);
    expect(state.marinesChasing).toBeGreaterThan(0);
    await shot(page, "review-heat-chase.png");
  });

  test("At sea: patrols leave an honest ship alone, chase a wanted one, and the fleet grows with Heat", async ({ page }) => {
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    await page.evaluate(() => window.__galewake?.placeNearPatrol());
    await page.waitForTimeout(1500);
    let state = await debug(page);
    expect(state.marinesChasing).toBe(0);
    const calmFleet = state.patrolCount;
    await page.evaluate(() => window.__galewake?.setHeat(3));
    await page.evaluate(() => window.__galewake?.placeNearPatrol());
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.marinesChasing ?? 0) > 0, undefined, { timeout: 8000 });
    await page.waitForFunction((n) => (window.__GALEWAKE_DEBUG__?.patrolCount ?? 0) > n, calmFleet, { timeout: 20000 });
    state = await debug(page);
    expect(state.heatPhase).toBe("pursuit");
    await shot(page, "review-sea-heat3.png");
  });

  for (const island of ISLANDS) {
    test(`${island.name}: landing and wilds`, async ({ page }) => {
      const errors = collectErrors(page);
      await startVoyage(page);
      await dockIsland(page, island.id);
      await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
      const layout = getIslandLayout(island.id);
      await shot(page, `review-${island.id}-landing.png`);
      await placeAt(page, layout.favourItem.x + 200, layout.favourItem.y + 60);
      await shot(page, `review-${island.id}-wilds.png`);
      expect(errors).toEqual([]);
    });
  }
});
