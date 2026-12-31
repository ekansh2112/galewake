import { expect, test, type Page } from "@playwright/test";
import { collectErrors, debug, dockIsland, shot, startVoyage, waitForScene } from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

// Dec 31 2026 depth pass: each island's trial plays differently, the bounty follows the
// captain, every island has its own song, and a boss retry starts at full health.

async function placeAt(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(([px, py]) => window.__galewake?.placeAt(px!, py!), [x, y]);
  await page.waitForTimeout(200);
}

async function interact(page: Page): Promise<void> {
  await page.evaluate(() => window.__galewake?.trialAction("interact"));
  await page.waitForTimeout(150);
}

async function island(page: Page): Promise<Record<string, unknown>> {
  return ((await debug(page)).island ?? {}) as Record<string, unknown>;
}

async function land(page: Page, id: string): Promise<void> {
  await startVoyage(page);
  await dockIsland(page, id);
  await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
}

test.describe("island depth", () => {
  test("Bellmarket: bells must ring in the order the bell-ringer gives; a wrong bell resets them", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "bellmarket");
    expect((await debug(page)).music.song).toBe("island:bellmarket");
    const { trial } = getIslandLayout("bellmarket");
    expect(trial.kind).toBe("bells");
    await placeAt(page, trial.points[1]!.x, trial.points[1]!.y + 40);
    expect((await debug(page)).interactTarget).toBe("RING BELL");
    await interact(page);
    expect((await island(page)).trialStep).toBe(0);
    for (const point of trial.points) {
      await placeAt(page, point.x, point.y + 40);
      await interact(page);
    }
    await page.waitForTimeout(800);
    expect((await island(page)).trialDone).toBe(true);
    expect((await debug(page)).sigils).toBe(1);
    await shot(page, "depth-bellmarket-bells.png");
    expect(errors).toEqual([]);
  });

  test("Cinder Shoals: waking the altar starts an eruption to survive", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "cinder-shoals");
    expect((await debug(page)).music.song).toBe("island:cinder-shoals");
    const { trial } = getIslandLayout("cinder-shoals");
    await placeAt(page, trial.target.x, trial.target.y + 50);
    expect((await debug(page)).interactTarget).toBe("OFFER AT ALTAR");
    await interact(page);
    expect(Number((await island(page)).eruptionMs)).toBeGreaterThan(15_000);
    await page.waitForTimeout(1500);
    await shot(page, "depth-cinder-eruption.png");
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.island?.trialDone === true, undefined, { timeout: 30_000 });
    expect((await debug(page)).sigils).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Glassreef: the sigil sits on a sandbar the tide covers", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "glassreef");
    const { trial } = getIslandLayout("glassreef");
    expect(trial.kind).toBe("tides");
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.island?.tide !== "low", undefined, { timeout: 20_000 });
    await placeAt(page, trial.flats[0]!.x + 120, trial.flats[0]!.y + 100);
    await page.waitForTimeout(400);
    await shot(page, "depth-glassreef-tide.png");
    await placeAt(page, trial.target.x, trial.target.y);
    await page.waitForTimeout(400);
    expect((await debug(page)).sigils).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Mirelight: catching every wisp gives the sigil", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "mirelight-mangrove");
    const start = (await island(page)).wisps as unknown[];
    expect(start.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 12 && !(await island(page)).trialDone; i += 1) {
      await page.evaluate(() => window.__galewake?.trialAction("catchWisp"));
      await page.waitForTimeout(250);
    }
    expect((await island(page)).trialDone).toBe(true);
    expect((await debug(page)).sigils).toBe(1);
    expect(errors).toEqual([]);
  });

  test("Iron Spire: spiking every cannon takes a held channel at each", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "iron-spire");
    const { trial } = getIslandLayout("iron-spire");
    expect(trial.kind).toBe("sabotage");
    // A marine who spots the captain stops the spiking, so keep at each gun until it counts.
    for (const [i, point] of trial.points.entries()) {
      for (let attempt = 0; attempt < 8 && Number((await island(page)).trialStep) <= i; attempt += 1) {
        await placeAt(page, point.x, point.y + 40);
        if ((await debug(page)).interactTarget === "SPIKE CANNON") await interact(page);
        await page
          .waitForFunction((n) => Number(window.__GALEWAKE_DEBUG__?.island?.trialStep) > n, i, { timeout: 6000 })
          .catch(() => undefined);
      }
      expect(Number((await island(page)).trialStep)).toBeGreaterThan(i);
    }
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.island?.trialDone === true, undefined, { timeout: 5000 });
    expect((await island(page)).trialDone).toBe(true);
    await shot(page, "depth-iron-spiked.png");
    expect(errors).toEqual([]);
  });

  test("a big bounty raises Heat on arrival and sends hunters ashore", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.setBounty(480));
    await dockIsland(page, "cinder-shoals");
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    let state = await debug(page);
    expect(state.bountyTier).toBe(3);
    expect(state.heat).toBeGreaterThanOrEqual(2);
    await page.evaluate(() => window.__galewake?.trialAction("spawnHunter"));
    await page.waitForTimeout(300);
    expect(Number((await island(page)).hunters)).toBeGreaterThan(0);
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.music.intensity ?? 0) >= 1);
    await shot(page, "depth-bounty-hunter.png");
    state = await debug(page);
    expect(state.bounty).toBe(480);
    expect(errors).toEqual([]);
  });

  test("losing to a boss and retrying brings it back at full health", async ({ page }) => {
    const errors = collectErrors(page);
    await land(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.enterBoss());
    await waitForScene(page, "boss");
    const full = (await debug(page)).bossHp;
    await page.evaluate((hp) => window.__galewake?.setBossHp(Math.floor(hp * 0.3)), full);
    expect((await debug(page)).bossHp).toBeLessThan(full);
    await page.evaluate(() => window.__galewake?.downPlayer());
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.overlay === "defeat");
    await page.evaluate(() => window.__galewake?.retryDefeat());
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.overlay === "none");
    expect((await debug(page)).bossHp).toBe(full);
    expect(errors).toEqual([]);
  });
});
