import { expect, test } from "@playwright/test";
import {
  ISLANDS,
  TOUCH,
  auditScreen,
  bootTitle,
  collectErrors,
  dockIsland,
  shot,
  startVoyage,
  tapGame,
  waitForOverlay,
  waitForScene,
} from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

test.describe("global mobile UI audit", () => {
  test("title, how to play, sea, overlays, and shipwreck stay readable", async ({ page }) => {
    const errors = collectErrors(page);
    await bootTitle(page);
    const title = await auditScreen(page, errors, "title");
    expect(title.fontSizes.some((size) => size >= 32)).toBe(true);
    expect(title.texts.join("\n")).toMatch(/GALEWAKE/);
    await shot(page, "galewake-mobile-title.png");

    await tapGame(page, 640, 323);
    await waitForOverlay(page, "howto");
    const howto = await auditScreen(page, errors, "howto");
    expect(howto.howToPlayText).toMatch(/Virtual Joystick/i);
    expect(howto.texts.join("\n")).toMatch(/HOW TO PLAY/);
    await shot(page, "galewake-mobile-howto.png");
    await tapGame(page, 640, 628);
    await waitForOverlay(page, "none");

    await page.evaluate(() => window.__galewake?.newVoyage());
    await waitForScene(page, "sea");
    await auditScreen(page, errors, "sea");
    await shot(page, "galewake-mobile-sea.png");

    await tapGame(page, TOUCH.log.x, TOUCH.log.y);
    await waitForOverlay(page, "log");
    const log = await auditScreen(page, errors, "log");
    expect(log.texts.join("\n")).toMatch(/CAPTAIN'S RUMOR JOURNAL/);
    expect(log.texts.join("\n")).toMatch(/Choices/);
    await tapGame(page, 640, 626);
    await waitForOverlay(page, "none");

    await tapGame(page, TOUCH.build.x, TOUCH.build.y);
    await waitForOverlay(page, "build");
    const build = await auditScreen(page, errors, "build");
    expect(build.texts.join("\n")).toMatch(/ECHO ARTS & UPGRADES/);
    expect(build.texts.join("\n")).toMatch(/CANNON/);
    await tapGame(page, 640, 638);
    await waitForOverlay(page, "none");

    await page.evaluate(() => window.__galewake?.shipwreck());
    await waitForOverlay(page, "defeat");
    const wreck = await auditScreen(page, errors, "shipwreck");
    expect(wreck.texts.join("\n")).toMatch(/SHIPWRECKED/);
    expect(wreck.texts.join("\n")).toMatch(/SAIL AGAIN/);
    expect(wreck.fontSizes.some((size) => size >= 42)).toBe(true);
    await shot(page, "galewake-mobile-shipwrecked.png");
  });

  test("every island, dialogue, boss, claimed, and ending screen passes the audit", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);

    for (const island of ISLANDS) {
      await dockIsland(page, island.id);
      await auditScreen(page, errors, `island:${island.id}`);

      const npc = getIslandLayout(island.id).npc;
      await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [npc.x, npc.y - 26]);
      await page.waitForTimeout(80);
      await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
      await waitForOverlay(page, "dialogue");
      const dialogue = await auditScreen(page, errors, `dialogue:${island.id}`);
      expect(dialogue.texts.join("\n")).toMatch(/TALK|Heat|g/i);
      await tapGame(page, 405, 615);
      await waitForOverlay(page, "none");

      await page.evaluate(() => window.__galewake?.enterBoss());
      await waitForScene(page, "boss");
      await page.waitForTimeout(200);
      await auditScreen(page, errors, `boss:${island.boss}`);

      if (island.id === "iron-spire") {
        await page.evaluate(() => window.__galewake?.setBossHp(0));
        await waitForOverlay(page, "ending");
        const ending = await auditScreen(page, errors, "ending");
        expect(ending.texts.join("\n")).toMatch(/THE LIBERATOR|THE CORSAIR|THE BROKER/);
        expect(ending.texts.join("\n")).toMatch(/NEW VOYAGE|RETURN TO TITLE/);
      } else {
        await page.evaluate(() => window.__galewake?.setBossHp(0));
        await waitForOverlay(page, "claimed");
        await auditScreen(page, errors, `claimed:${island.id}`);
        await tapGame(page, 640, 568);
        await waitForScene(page, "sea");
      }
    }
  });
});
