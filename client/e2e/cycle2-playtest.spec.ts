import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";
fs.mkdirSync(ARTIFACTS, { recursive: true });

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

async function sampleOcean(page: Page): Promise<{ r: number; g: number; b: number; stripe: number }> {
  return page.evaluate(() => {
    const src = document.querySelector("#sea") as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = src.width;
    copy.height = src.height;
    const ctx = copy.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, copy.width, copy.height);
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    let stripe = 0;
    const lum = (i: number) => 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    for (let y = Math.floor(height * 0.38); y < Math.floor(height * 0.78); y += 7) {
      for (let x = Math.floor(width * 0.22); x < Math.floor(width * 0.78); x += 7) {
        const i = (y * width + x) * 4;
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
        n += 1;
        const d = ((y + 12) * width + (x + 12)) * 4;
        const h = (y * width + (x + 12)) * 4;
        stripe += Math.abs(lum(i) - lum(d)) - Math.abs(lum(i) - lum(h));
      }
    }
    return { r: r / n, g: g / n, b: b / n, stripe: stripe / n };
  });
}

async function enterSea(page: Page, contract = "#contract-bounty"): Promise<void> {
  await page.click("#play-now");
  await page.waitForSelector("#contract-board", { timeout: 20000 });
  await page.click(contract);
  await page.waitForSelector("#sail-hud", { timeout: 15000 });
}

test("cycle 2 desktop juice, shipyard, push deeper, and HUD layout", async ({ browser }: { browser: Browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await boot(page);
  await shot(page, "c2_title_sunlit.png");
  await enterSea(page);
  await page.waitForTimeout(400);

  await expect(page.locator("#pc-hotbar")).toBeVisible();
  await expect(page.locator("#touch-actions")).toBeHidden();
  await expect(page.locator("#fire-btn")).toBeHidden();
  await expect(page.locator("#stick-zone")).toBeHidden();

  const ocean = await sampleOcean(page);
  expect(ocean.b).toBeGreaterThan(110);
  expect(ocean.g).toBeGreaterThan(90);
  expect(ocean.r).toBeLessThan(90);
  expect(ocean.stripe).toBeLessThan(16);

  const hudIds = ["#contract-beacon", "#radar", "#hearts", "#objective", "#pc-hotbar", "#gale-meter"];
  for (const sel of hudIds) {
    if ((await page.locator(sel).count()) === 0) continue;
    if (sel === "#contract-beacon" && (await page.locator(sel).isHidden())) continue;
    const box = await page.locator(sel).boundingBox();
    expect(box, sel).toBeTruthy();
  }
  expect(await boxesOverlap(page, "#radar", "#objective")).toBe(false);
  expect(await boxesOverlap(page, "#pc-hotbar", "#radar")).toBe(false);

  await page.evaluate(() => window.__galewake!.teleport(168, -36));
  await page.evaluate(() => window.__galewake!.clearShield());
  const patrol = await page.evaluate(() => window.__galewake!.nearestRaiderPos());
  expect(patrol).toBeTruthy();
  for (let i = 0; i < 8; i += 1) {
    const live = await page.evaluate(() => window.__galewake!.nearestRaiderPos());
    if (!live) break;
    await page.evaluate(({ x, y }) => window.__galewake!.aimAt(x, y), live!);
    await page.keyboard.press(" ");
    await page.waitForTimeout(180);
  }
  await page.evaluate(() => window.__galewake!.forceCombo(5));
  await expect(page.locator("#combo-badge")).toContainText("FEVER");
  const combo = await page.evaluate(() => window.__galewake!.getState());
  expect(combo.streakMult).toBeGreaterThanOrEqual(4);

  await page.evaluate(() => window.__galewake!.fillGale());
  const charged = await page.evaluate(() => window.__galewake!.getState());
  expect(charged.galeReady).toBe(true);
  await page.keyboard.press("q");
  await page.waitForTimeout(120);
  const burst = await page.evaluate(() => window.__galewake!.getState());
  expect(burst.galeCharge).toBe(0);
  await shot(page, "c2_desktop_combat_juice.png");

  await page.evaluate(() => window.__galewake!.teleport(610, -610));
  await page.waitForTimeout(350);
  const ember = await sampleOcean(page);
  expect(Math.abs(ember.g - ocean.g) + Math.abs(ember.b - ocean.b) + Math.abs(ember.r - ocean.r)).toBeGreaterThan(8);
  expect(ember.r).toBeLessThan(110);
  await shot(page, "c2_ember_caldera_volcano.png");

  await page.evaluate(() => window.__galewake!.completeActiveContract());
  await page.waitForSelector("#perk-draft", { timeout: 8000 });
  await page.locator(".perk-card").first().click();
  await page.waitForSelector("#chain-choice", { timeout: 8000 });
  await expect(page.locator("#push-deeper")).toContainText("PUSH DEEPER");
  await expect(page.locator("#sail-bank")).toContainText("SAIL TO BANK");
  await shot(page, "c2_push_deeper_choice.png");
  await page.click("#push-deeper");
  await page.waitForSelector("#sail-hud");
  const chained = await page.evaluate(() => window.__galewake!.getState());
  expect(chained.contract?.complete).toBeFalsy();
  expect(chained.chainIndex).toBeGreaterThanOrEqual(1);
  expect(chained.chainMult).toBeGreaterThanOrEqual(1.5);
  expect(chained.perks.length).toBeGreaterThan(0);

  await page.evaluate(() => window.__galewake!.visitShipyard());
  await page.waitForSelector("#harbor-sheet");
  const yard = await page.locator("#harbor-sheet").innerText();
  expect(yard).toContain("Swift Sloop");
  expect(yard).toContain("Corsair Brig");
  expect(yard).toContain("Galewind Frigate");
  await shot(page, "c2_shipyard_classes.png");
  const beforeHull = (await page.evaluate(() => window.__galewake!.getState())).maxHull;
  await expect
    .poll(async () => {
      const current = await page.evaluate(() => window.__galewake!.getState());
      if (current.shipClass === "brig") return current.shipClass;
      await page.locator('.ship-class-card[data-ship="brig"] button').click();
      return (await page.evaluate(() => window.__galewake!.getState())).shipClass;
    }, { timeout: 6000 })
    .toBe("brig");
  const brig = await page.evaluate(() => window.__galewake!.getState());
  expect(brig.shipClass).toBe("brig");
  expect(brig.maxHull).toBeGreaterThan(beforeHull);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("galewake.profile") || "{}"));
  expect(stored.shipClass).toBe("brig");
  expect(stored.unlockedShips).toContain("brig");

  expect(errors, errors.join(" | ")).toEqual([]);
  await context.close();
});

test("cycle 2 mobile HUD has no beacon overlap and keeps touch controls", async ({ browser }: { browser: Browser }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await boot(page);
  await enterSea(page);
  await page.waitForTimeout(500);
  await expect(page.locator("#stick-zone")).toBeVisible();
  await expect(page.locator("#fire-btn")).toBeVisible();
  await expect(page.locator("#dash-btn")).toBeVisible();
  await expect(page.locator("#burst-btn")).toBeVisible();
  await expect(page.locator("#pc-hotbar")).toBeHidden();

  const beacon = page.locator("#contract-beacon");
  await expect(beacon).toBeVisible();
  const beaconBox = await beacon.boundingBox();
  expect(beaconBox).toBeTruthy();
  expect(beaconBox!.y).toBeGreaterThanOrEqual(96);
  expect(beaconBox!.x).toBeGreaterThanOrEqual(96);
  expect(beaconBox!.x + beaconBox!.width).toBeLessThanOrEqual(844 - 120);
  expect(beaconBox!.y + beaconBox!.height).toBeLessThanOrEqual(390 - 110);
  expect(await boxesOverlap(page, "#contract-beacon", "#radar")).toBe(false);
  expect(await boxesOverlap(page, "#contract-beacon", "#fs-btn")).toBe(false);
  expect(await boxesOverlap(page, "#radar", "#fs-btn")).toBe(false);
  expect(await boxesOverlap(page, "#fire-btn", "#radar")).toBe(false);

  const canvas = await page.evaluate(() => window.__galewake!.getState().canvas);
  expect(canvas.width).toBeGreaterThanOrEqual(Math.round(canvas.clientWidth * Math.min(2, canvas.pixelRatio)) - 2);

  const stick = await page.locator("#stick-zone").boundingBox();
  const fire = await page.locator("#fire-btn").boundingBox();
  const dash = await page.locator("#dash-btn").boundingBox();
  const cdp = await context.newCDPSession(page);
  const sx = stick!.x + stick!.width * 0.38;
  const sy = stick!.y + stick!.height * 0.68;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: sx, y: sy, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: sx + 30, y: sy - 24, id: 1 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: sx + 30, y: sy - 24, id: 1 },
      { x: fire!.x + fire!.width / 2, y: fire!.y + fire!.height / 2, id: 2 },
    ],
  });
  await page.waitForTimeout(80);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [{ x: sx + 30, y: sy - 24, id: 1 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: sx + 30, y: sy - 24, id: 1 },
      { x: dash!.x + dash!.width / 2, y: dash!.y + dash!.height / 2, id: 3 },
    ],
  });
  await page.waitForTimeout(280);
  await shot(page, "c2_mobile_clean_hud.png");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const mid = await page.evaluate(() => window.__galewake!.getState());
  expect(mid.shotsFired ?? 0).toBeGreaterThan(0);
  expect(mid.dashCount ?? 0).toBeGreaterThan(0);
  await context.close();
});
