import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = "/opt/cursor/artifacts";

async function shot(page: import("@playwright/test").Page, name: string): Promise<void> {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: true });
}

test("plays title through sea, island choice, overlays, boss, and return", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/");
  await page.waitForFunction(() => window.__galewake?.ready === true && window.__galewake.scene === "title");
  await shot(page, "galewake-title.png");

  await page.evaluate(() => window.__galewake?.newVoyage());
  await page.waitForFunction(() => window.__galewake?.scene === "sea");
  await page.waitForTimeout(400);

  await page.keyboard.down("d");
  await page.waitForTimeout(350);
  await page.keyboard.up("d");
  await page.evaluate(() => {
    window.__galewake?.fireCannon();
    window.__galewake?.fireEcho();
    window.__galewake?.dash();
  });
  await page.waitForTimeout(250);
  await shot(page, "galewake-sea.png");

  const windglass = await page.evaluate(() => window.__galewake?.snapshot().player.position);
  expect(windglass).toBeTruthy();

  await page.evaluate(() => {
    window.__galewake?.teleportNear("lantern-quay");
    window.__galewake?.dock("lantern-quay");
  });
  await page.waitForFunction(() => window.__galewake?.scene === "island");
  await page.waitForTimeout(300);

  await page.evaluate(() => window.__galewake?.talk());
  await page.waitForFunction(() => window.__galewake?.overlay === "dialogue");
  await shot(page, "galewake-island-choice.png");
  await page.evaluate(() => window.__galewake?.choose("aid"));
  await page.waitForFunction(() => window.__galewake?.overlay === "none");

  await page.evaluate(() => window.__galewake?.openBuild());
  await page.waitForFunction(() => window.__galewake?.overlay === "build");
  await shot(page, "galewake-build.png");
  await page.evaluate(() => window.__galewake?.closeOverlay());

  await page.evaluate(() => window.__galewake?.openLog());
  await page.waitForFunction(() => window.__galewake?.overlay === "log");
  await shot(page, "galewake-log.png");
  await page.evaluate(() => window.__galewake?.closeOverlay());

  const hpBefore = await page.evaluate(() => {
    window.__galewake?.enterBoss();
    return 0;
  });
  void hpBefore;
  await page.waitForFunction(() => window.__galewake?.scene === "boss");
  await page.waitForFunction(() => (window.__galewake?.bossHp() ?? 0) > 0);
  await page.waitForFunction(() => window.__galewake?.bossTelegraph() === true, undefined, { timeout: 12000 });
  const hp = await page.evaluate(() => window.__galewake?.bossHp() ?? 0);
  await page.evaluate(() => window.__galewake?.attack());
  await page.waitForTimeout(200);
  const hpAfter = await page.evaluate(() => window.__galewake?.bossHp() ?? 0);
  expect(hpAfter).toBeLessThanOrEqual(hp);
  await shot(page, "galewake-boss.png");

  await page.evaluate(() => window.__galewake?.setSail());
  await page.waitForFunction(() => window.__galewake?.scene === "sea");
  await shot(page, "galewake-return-sea.png");

  expect(errors, errors.join("\n")).toEqual([]);
});
