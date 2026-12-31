import { expect, test } from "@playwright/test";
import { collectErrors, debug, dockIsland, shot, startVoyage, tapGame, TOUCH } from "./helpers";

// 2.5D pass: the day turns to night, marines see less far in the dark, a glowing bottle
// at night holds a treasure map, and the X on the island it names can be dug up.

test.describe("day and night", () => {
  test("night at sea brings a map bottle; its map points the compass at an island", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    expect((await debug(page)).timeOfDay).toBe("day");
    await page.evaluate(() => window.__galewake?.setDayPhase(0.75));
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.night ?? 0) > 0.9);
    expect((await debug(page)).texts.join("\n")).toMatch(/NIGHT/);
    await page.waitForFunction(() => (window.__GALEWAKE_DEBUG__?.mapBottles?.length ?? 0) > 0, undefined, { timeout: 20_000 });
    await shot(page, "night-sea-bottle.png");
    const bottle = (await debug(page)).mapBottles![0]!;
    await page.evaluate(([x, y]) => window.__galewake?.placeAt(x!, y!), [bottle.x, bottle.y]);
    await page.waitForFunction(() => Boolean(window.__GALEWAKE_DEBUG__?.treasure));
    const after = await debug(page);
    expect(after.objectiveBanner ?? "").toMatch(/TREASURE MAP: Sail .+ to /);
    expect(after.texts.join("\n")).toMatch(/TREASURE MAP!/);
    expect(errors).toEqual([]);
  });

  test("the X on the map's island digs up gold once", async ({ page }) => {
    const errors = collectErrors(page);
    await startVoyage(page);
    await page.evaluate(() => window.__galewake?.grantTreasureMap("glassreef"));
    await dockIsland(page, "glassreef");
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    const spot = (await debug(page)).treasureAt;
    expect(spot).toBeTruthy();
    await page.evaluate(() => window.__galewake?.placeAtTreasure());
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.interactTarget === "DIG FOR TREASURE");
    const gold = (await debug(page)).gold;
    await tapGame(page, TOUCH.interact.x, TOUCH.interact.y);
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.treasureAt === null);
    const dug = await debug(page);
    expect(dug.gold).toBeGreaterThan(gold + 50);
    expect(dug.treasure).toBeNull();
    expect(dug.interactTarget).not.toBe("DIG FOR TREASURE");
    await shot(page, "treasure-dug.png");
    expect(errors).toEqual([]);
  });

  test("night falls on an island and the HUD says to sneak", async ({ page }) => {
    await startVoyage(page);
    await dockIsland(page, "lantern-quay");
    await page.evaluate(() => window.__galewake?.setDayPhase(0.75));
    await page.waitForFunction(() => window.__GALEWAKE_DEBUG__?.timeOfDay === "night");
    await shot(page, "night-island.png");
    expect((await debug(page)).texts.join("\n")).toMatch(/NIGHT · SNEAK/);
  });
});
