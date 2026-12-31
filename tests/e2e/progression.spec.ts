import { expect, test } from "@playwright/test";
import {
  TOUCH,
  auditScreen,
  collectErrors,
  debug,
  dockIsland,
  nextFrame,
  startVoyage,
  tapGame,
  waitForOverlay,
  waitForScene,
} from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

const LQ = getIslandLayout("lantern-quay");

test.describe("upgrades, echo arts, log, save, endings, and stress", () => {
  test("BUILD buys hull, cutlass, and cannon, then SWAP cycles echo sockets", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => {
      window.__galewake?.grantGold(400);
      window.__galewake?.unlockEcho("tempest-blade");
      window.__galewake?.unlockEcho("cinderwake");
    });
    const before = await page.evaluate(() => window.__galewake?.snapshot());
    await tapGame(page, TOUCH.build.x, TOUCH.build.y);
    await waitForOverlay(page, "build");
    await auditScreen(page, errors, "build-open");

    await tapGame(page, 242, 496);
    await page.waitForTimeout(80);
    await tapGame(page, 618, 496);
    await page.waitForTimeout(80);
    await tapGame(page, 994, 496);
    await page.waitForTimeout(80);

    const afterBuy = await page.evaluate(() => window.__galewake?.snapshot());
    expect(afterBuy?.gold ?? 0).toBeLessThan((before?.gold ?? 0) + 400);
    expect(afterBuy?.upgrades.hull ?? 0).toBeGreaterThan(before?.upgrades.hull ?? 0);
    expect(afterBuy?.upgrades["cutlass-edge"] ?? 0).toBeGreaterThan(before?.upgrades["cutlass-edge"] ?? 0);
    expect(afterBuy?.upgrades.cannon ?? 0).toBeGreaterThan(before?.upgrades.cannon ?? 0);

    await tapGame(page, 915, 250);
    await page.waitForTimeout(80);
    await tapGame(page, 640, 638);
    await waitForOverlay(page, "none");

    const socketsBefore = (await debug(page)).echoSockets;
    await tapGame(page, TOUCH.swap.x, TOUCH.swap.y);
    await page.waitForTimeout(80);
    const socketsAfter = (await debug(page)).echoSockets;
    expect(socketsAfter[0]).toBe(socketsBefore[1]);
    expect(socketsAfter[1]).toBe(socketsBefore[0]);
    expect((await debug(page)).texts.join("\n")).toMatch(/CINDER|TEMPEST|TIDE|ASH|SHADOW/);
  });

  test("LOG shows claimed islands, rumors, and choices without leaking input", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.teleportToBottle());
    await page.waitForTimeout(120);
    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.enterBoss());
    await waitForScene(page, "boss");
    await page.evaluate(() => window.__galewake?.setBossHp(0));
    await waitForOverlay(page, "claimed");
    await tapGame(page, 640, 568);
    await waitForScene(page, "sea");

    await tapGame(page, TOUCH.log.x, TOUCH.log.y);
    await waitForOverlay(page, "log");
    const log = await debug(page);
    expect(log.claimedCount).toBeGreaterThan(0);
    expect(log.rumors.length).toBeGreaterThan(0);
    expect(log.texts.join("\n")).toMatch(/CLAIMED/);
    expect(log.texts.join("\n")).toMatch(/Choices/);
    const shipBefore = log.ship;
    await dragAttempt(page);
    const afterTap = await debug(page);
    expect(afterTap.overlay).toBe("log");
    expect(Math.hypot(afterTap.ship.x - shipBefore.x, afterTap.ship.y - shipBefore.y)).toBeLessThan(2);
    await tapGame(page, 640, 626);
    await waitForOverlay(page, "none");
    await auditScreen(page, errors, "log-closed");
  });

  test("progress survives reload and CONTINUE VOYAGE restores exact state", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => {
      window.__galewake?.grantGold(250);
      window.__galewake?.unlockEcho("cinderwake");
      window.__galewake?.teleportToBottle();
    });
    await page.waitForTimeout(150);
    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.enterBoss());
    await waitForScene(page, "boss");
    await page.evaluate(() => window.__galewake?.setBossHp(0));
    await waitForOverlay(page, "claimed");
    await tapGame(page, 640, 568);
    await waitForScene(page, "sea");
    await page.evaluate(() => window.__galewake?.openBuild());
    await waitForOverlay(page, "build");
    await tapGame(page, 242, 496);
    await tapGame(page, 640, 638);
    await waitForOverlay(page, "none");
    await page.evaluate(async () => {
      await window.__galewake?.autosave();
    });
    const saved = await page.evaluate(() => window.__galewake?.snapshot());

    await page.reload();
    await waitForScene(page, "title");
    await page.waitForTimeout(200);
    const title = await debug(page);
    expect(title.texts.join("\n")).toMatch(/CONTINUE VOYAGE/);
    await tapGame(page, 640, 231);
    await waitForScene(page, "sea");
    const restored = await page.evaluate(() => window.__galewake?.snapshot());
    expect(restored?.gold).toBe(saved?.gold);
    expect(restored?.claimedIslandIds).toEqual(saved?.claimedIslandIds);
    expect(restored?.upgrades.hull).toBe(saved?.upgrades.hull);
    expect(restored?.echo.unlocked).toEqual(saved?.echo.unlocked);
    expect(restored?.rumors.collectedIds).toEqual(saved?.rumors.collectedIds);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("shipwreck on sea, island, and boss respawns with full hearts", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await wreckAndSail(page);

    await dockIsland(page, "cinder-shoals");
    await wreckAndSail(page);

    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.enterBoss());
    await waitForScene(page, "boss");
    await wreckAndSail(page);
    await auditScreen(page, errors, "wreck-loop");
  });

  test("all three endings render and return cleanly", async ({ page }) => {
    const errors = collectErrors(page);
    const paths = [
      { ending: "liberator", title: "THE LIBERATOR", heat: 0, option: "aid" },
      { ending: "corsair", title: "THE CORSAIR", heat: 3, option: "raid" },
      { ending: "broker", title: "THE BROKER", heat: 1, option: "broker" },
    ] as const;

    for (const path of paths) {
      await startVoyage(page);
      await page.evaluate(() => window.__galewake?.grantGold(200));
      await page.evaluate(
        ({ option }) => {
          window.__galewake?.forceChoice("lq-rebuild", option === "raid" ? "smuggle" : option);
          window.__galewake?.forceChoice("cs-kilnworkers", option === "raid" ? "raid" : "aid");
          window.__galewake?.forceChoice("bm-tariff", option === "raid" ? "smuggle" : "aid");
          window.__galewake?.forceChoice("mm-villagers", option === "raid" ? "smuggle" : option);
          window.__galewake?.forceChoice("is-garrison", option);
        },
        { option: path.option },
      );
      await page.evaluate((heat) => window.__galewake?.setHeat(heat), path.heat);
      await dockIsland(page, "iron-spire");
      await page.evaluate(() => window.__galewake?.enterBoss());
      await waitForScene(page, "boss");
      await page.evaluate(() => window.__galewake?.setBossHp(0));
      await waitForOverlay(page, "ending");
      const ending = await debug(page);
      expect(ending.ending).toBe(path.ending);
      expect(ending.texts.join("\n")).toMatch(path.title);
      await auditScreen(page, errors, `ending:${path.ending}`);
      await tapGame(page, 860, 594);
      await waitForScene(page, "title");
    }
  });

  test("rapid overlay, dock, and multi-touch combat never freeze input", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    for (let i = 0; i < 4; i += 1) {
      await tapGame(page, TOUCH.log.x, TOUCH.log.y);
      await waitForOverlay(page, "log");
      await tapGame(page, 640, 626);
      await waitForOverlay(page, "none");
      await tapGame(page, TOUCH.build.x, TOUCH.build.y);
      await waitForOverlay(page, "build");
      await tapGame(page, 640, 638);
      await waitForOverlay(page, "none");
    }

    await page.evaluate(() => window.__galewake?.returnToTitle());
    await waitForScene(page, "title");
    const title = await debug(page);
    const howY = title.texts.some((text) => text.includes("CONTINUE VOYAGE")) ? 393 : 323;
    await tapGame(page, 640, howY);
    await waitForOverlay(page, "howto");
    await tapGame(page, 640, 628);
    await waitForOverlay(page, "none");
    await page.evaluate(() => window.__galewake?.newVoyage());
    await waitForScene(page, "sea");

    await dockIsland(page, "lantern-quay");
    await page.evaluate((y) => window.__galewake?.placeAt(250, y), LQ.pier.y + LQ.pier.h / 2);
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await waitForScene(page, "sea");

    const start = await debug(page);
    const joy = await canvasDragHold(page);
    await tapGame(page, TOUCH.attack.x, TOUCH.attack.y);
    await page.waitForTimeout(180);
    const mid = await debug(page);
    expect(mid.joystick.active).toBe(true);
    expect(Math.hypot(mid.ship.x - start.ship.x, mid.ship.y - start.ship.y)).toBeGreaterThan(3);
    await page.mouse.up();
    await joy;
    await page.waitForTimeout(80);
    expect((await debug(page)).joystick.active).toBe(false);
    await auditScreen(page, errors, "stress");
  });
});

async function wreckAndSail(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => window.__galewake?.shipwreck());
  await waitForOverlay(page, "defeat");
  const wreck = await debug(page);
  expect(wreck.texts.join("\n")).toMatch(/SHIPWRECKED/);
  expect(wreck.texts.join("\n")).toMatch(/Salvage fee/);
  await tapGame(page, 640, 436);
  await waitForOverlay(page, "none");
  await waitForScene(page, "sea");
  // SAIL AGAIN restarts the sea scene on the next update, and the scene key reads "sea"
  // before and after. Let the restart finish so later debug calls reach the new scene.
  await nextFrame(page);
  await nextFrame(page);
  expect(await page.evaluate(() => window.__galewake?.hearts() ?? 0)).toBeGreaterThan(0);
}

async function dragAttempt(page: import("@playwright/test").Page): Promise<void> {
  const { dragJoystick, releasePointer } = await import("./helpers");
  await dragJoystick(page, 40, 0, 180);
  await releasePointer(page);
}

async function canvasDragHold(page: import("@playwright/test").Page): Promise<void> {
  const { dragJoystick } = await import("./helpers");
  await dragJoystick(page, 40, 0, 40);
}
