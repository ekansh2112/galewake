import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";
fs.mkdirSync(ARTIFACTS, { recursive: true });

const SNAKE_KEYS = [
  "twin_broadside",
  "chain_shot",
  "ramming_prow",
  "powder_kegs",
  "tailwind_sails",
  "emergency_patch",
  "gold_magnet",
];

async function boot(page: Page): Promise<void> {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("#title-screen", { timeout: 20000 });
  await page.waitForFunction(() => window.__galewakeReady, null, { timeout: 25000 });
}

async function shot(page: Page, name: string): Promise<void> {
  await page.evaluate(async () => {
    const canvas = document.querySelector("#sea") as HTMLCanvasElement | null;
    if (!canvas) return;
    let snap = document.getElementById("webgl-snap") as HTMLImageElement | null;
    if (!snap) {
      snap = document.createElement("img");
      snap.id = "webgl-snap";
      snap.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;";
      document.body.append(snap);
    }
    const url = canvas.toDataURL("image/png");
    await new Promise((resolve) => {
      snap!.onload = () => resolve(null);
      snap!.src = url;
      if (snap!.complete) resolve(null);
    });
  });
  await page.waitForTimeout(40);
  await page.screenshot({ path: path.join(ARTIFACTS, name), fullPage: true });
  await page.evaluate(() => document.getElementById("webgl-snap")?.remove());
}

async function enterSea(page: Page, contract = "#contract-bounty"): Promise<void> {
  await page.click("#play-now");
  await page.waitForSelector("#contract-board", { timeout: 20000 });
  await page.click(contract);
  await page.waitForSelector("#sail-hud", { timeout: 15000 });
}

async function boxesOverlap(page: Page, a: string, b: string): Promise<boolean> {
  const left = await page.locator(a).boundingBox();
  const right = await page.locator(b).boundingBox();
  if (!left || !right) return false;
  return !(
    left.x + left.width < right.x ||
    right.x + right.width < left.x ||
    left.y + left.height < right.y ||
    right.y + right.height < left.y
  );
}

async function assertNoSnakePerks(page: Page): Promise<void> {
  const html = await page.locator("#ui-root").innerHTML();
  const text = await page.locator("#ui-root").innerText();
  for (const key of SNAKE_KEYS) {
    expect(html, `DOM leaked ${key}`).not.toContain(key);
    expect(text, `visible text leaked ${key}`).not.toContain(key);
  }
}

test("cycle 3 desktop HUD, wind stream, boss beacon, kraken perks", async ({ browser }: { browser: Browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await boot(page);
  await shot(page, "c3_title_polished.png");
  await enterSea(page);
  await page.waitForTimeout(400);

  const far = await page.evaluate(() => window.__galewake!.getState());
  expect(Math.hypot(far.x - 610, far.y + 610)).toBeGreaterThan(250);
  await expect(page.locator("#boss-bar")).toBeHidden();
  await expect(page.locator("#contract-beacon")).toBeVisible();

  await page.evaluate(() => window.__galewake!.teleport(320, -320));
  await page.keyboard.down("d");
  await page.keyboard.down("w");
  await page.waitForTimeout(700);
  const boosted = await page.evaluate(() => window.__galewake!.getState());
  await page.keyboard.up("d");
  await page.keyboard.up("w");
  expect(boosted.inWindStream).toBe(true);
  expect(boosted.windBoost).toBe(1.55);
  await expect(page.locator("#wind-pill")).toContainText("WIND STREAM +55%");
  await shot(page, "c3_wind_stream_sailing.png");

  await page.evaluate(() => window.__galewake!.teleport(40, 200));
  await page.keyboard.down("d");
  await page.waitForTimeout(700);
  const cruise = await page.evaluate(() => window.__galewake!.getState());
  await page.keyboard.up("d");
  expect(cruise.inWindStream).toBe(false);
  expect(boosted.speed).toBeGreaterThan(cruise.speed * 1.2);

  await page.evaluate(() => window.__galewake!.teleport(610, -610));
  await page.waitForTimeout(350);
  await expect(page.locator("#contract-beacon")).toBeHidden();
  await expect(page.locator("#boss-bar")).toBeVisible();
  await expect(page.locator("#boss-bar")).toContainText("Captain Redwake");
  await shot(page, "c3_boss_fight_no_beacon_overlap.png");

  await page.evaluate(() => window.__galewake!.completeActiveContract());
  await page.waitForSelector("#perk-draft", { timeout: 8000 });
  await assertNoSnakePerks(page);
  await page.locator(".perk-card").first().click();
  await page.waitForSelector("#chain-choice", { timeout: 8000 });
  await page.click("#push-deeper");
  await page.waitForSelector("#sail-hud");
  await page.evaluate(() => window.__galewake!.grantPerk("powder_kegs"));
  await page.waitForTimeout(200);
  await expect(page.locator("#perk-row")).toContainText("Powder Kegs");
  await assertNoSnakePerks(page);

  await page.evaluate(() => window.__galewake!.teleport(-620, 640));
  await page.evaluate(() => window.__galewake!.spawnKraken());
  await page.waitForTimeout(1600);
  const kraken = await page.evaluate(() => window.__galewake!.getState());
  expect(kraken.screen).toBe("sail");
  expect(kraken.kraken?.alive).toBeTruthy();
  await expect(page.locator("#perk-row")).toContainText("Powder Kegs");
  await expect(page.locator("#contract-beacon")).toBeHidden();
  await shot(page, "c3_kraken_or_convoy_event.png");

  expect(errors, errors.join(" | ")).toEqual([]);
  await context.close();
});

test("cycle 3 mobile app-grade HUD has no distant boss bar or joystick overlap", async ({ browser }: { browser: Browser }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await boot(page);
  await enterSea(page);
  await page.waitForTimeout(500);
  await expect(page.locator("#boss-bar")).toBeHidden();
  await expect(page.locator("#forts-pill")).toBeHidden();
  await expect(page.locator("#stick-zone")).toBeVisible();
  await expect(page.locator("#emote-toggle")).toBeVisible();

  const stick = await page.locator("#stick-zone").boundingBox();
  const stack = await page.locator(".hud-left-stack").boundingBox();
  expect(stick).toBeTruthy();
  expect(stack).toBeTruthy();
  expect(stack!.y + stack!.height).toBeLessThan(stick!.y + 8);
  expect(await boxesOverlap(page, ".hud-left-stack", "#stick")).toBe(false);
  expect(await boxesOverlap(page, "#hearts", "#fire-btn")).toBe(false);

  await page.locator("#emote-toggle").click();
  await expect(page.locator("#emote-bar")).toBeVisible();
  const emoteBar = await page.locator("#emote-bar").boundingBox();
  expect(emoteBar).toBeTruthy();
  expect(emoteBar!.x).toBeGreaterThan(844 * 0.55);
  expect(emoteBar!.x + emoteBar!.width).toBeLessThanOrEqual(844 - 8);
  expect(await boxesOverlap(page, "#emote-bar", "#stick")).toBe(false);
  expect(await boxesOverlap(page, "#emote-bar", "#emote-toggle")).toBe(false);
  await expect(page.locator("#emote-attack")).toContainText("Attack!");
  await shot(page, "c3_mobile_app_grade_hud.png");
  await context.close();
});

test("cycle 3 two clients see ships, handles, and live emotes", async ({ browser }: { browser: Browser }) => {
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  await boot(a);
  await boot(b);
  await a.waitForFunction(() => (document.querySelector("#live-pill")?.textContent || "").includes("2 online"), null, {
    timeout: 20000,
  });
  await enterSea(a);
  await enterSea(b);
  await a.evaluate(() => window.__galewake!.teleport(160, 120));
  await b.evaluate(() => window.__galewake!.teleport(188, 132));
  await expect
    .poll(async () => (await b.evaluate(() => window.__galewake!.getState())).remotes?.length ?? 0, { timeout: 12000 })
    .toBeGreaterThan(0);

  await a.keyboard.press("1");
  await expect(a.locator(".speech-bubble.local")).toContainText("Ahoy!", { timeout: 4000 });
  await expect
    .poll(async () => b.locator(".speech-bubble").allInnerTexts(), { timeout: 8000 })
    .toEqual(expect.arrayContaining([expect.stringMatching(/Ahoy!/)]));

  const remote = await b.evaluate(() => window.__galewake!.getState().remoteSailors ?? []);
  expect(remote.length).toBeGreaterThan(0);
  expect(remote[0]!.handle.startsWith("@")).toBe(true);
  await expect(a.locator("#mp-pill")).toContainText("2 online");
  await shot(a, "c3_multiplayer_live_ships_emote.png");
  await ctxA.close();
  await ctxB.close();
});
