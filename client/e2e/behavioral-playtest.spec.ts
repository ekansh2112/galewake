import { expect, test, type Browser, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";
fs.mkdirSync(ARTIFACTS, { recursive: true });

type Score = { id: string; title: string; pass: boolean; detail: string };
const scorecards: Record<string, Score[]> = {};

function record(viewport: string, score: Score): void {
  scorecards[viewport] ??= [];
  scorecards[viewport]!.push(score);
}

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

async function releaseSteer(page: Page, mobile: boolean): Promise<void> {
  if (!mobile) {
    for (const key of ["w", "a", "s", "d"]) await page.keyboard.up(key);
    return;
  }
  await page.mouse.up().catch(() => undefined);
}

async function dodgeThreats(page: Page, mobile: boolean): Promise<boolean> {
  const state = await page.evaluate(() => window.__galewake!.getState());
  if (state.screen !== "sail") return false;
  if (!(state.telegraphing || state.enemyShots > 0)) return false;
  if (mobile) {
    await page.click("#dash-btn", { timeout: 800, force: true }).catch(() => undefined);
    return true;
  }
  await page.keyboard.press("Shift");
  return false;
}

async function sailToward(page: Page, mobile: boolean, tx: number, ty: number, timeoutMs: number, close = 32): Promise<boolean> {
  const start = Date.now();
  let lastDash = 0;
  let lastFire = 0;
  let stickHeld = false;
  let lastX = 0;
  let lastY = 0;
  let stuckSince = 0;
  while (Date.now() - start < timeoutMs) {
    const state = await page.evaluate(() => window.__galewake!.getState());
    if (state.screen === "sunk" || state.screen === "harbor" || state.screen === "sunk") {
      await releaseSteer(page, mobile);
      return false;
    }
    if (state.screen === "perks") {
      await page.locator(".perk-card").first().click().catch(() => undefined);
      await page.waitForTimeout(200);
      continue;
    }
    if (state.screen !== "sail") {
      await releaseSteer(page, mobile);
      return false;
    }
    const dashed = await dodgeThreats(page, mobile);
    if (dashed) stickHeld = false;
    if (state.hull <= 2) {
      const repair = (state.loot ?? []).find((item) => item.kind === "repair" && Math.hypot(item.x - state.x, item.y - state.y) < 90);
      if (repair) {
        tx = repair.x;
        ty = repair.y;
      }
    }
    const threat = await page.evaluate(() => window.__galewake!.nearestRaiderPos());
    if (threat && Math.hypot(threat.x - state.x, threat.y - state.y) < 110 && Date.now() - lastFire > 450) {
      if (mobile) await releaseSteer(page, mobile);
      stickHeld = false;
      await fireAt(page, mobile, threat.x, threat.y);
      lastFire = Date.now();
    }
    if (Math.hypot(state.x - lastX, state.y - lastY) < 1.2) {
      if (!stuckSince) stuckSince = Date.now();
    } else {
      stuckSince = 0;
      lastX = state.x;
      lastY = state.y;
    }
    const dx = tx - state.x + (stuckSince && Date.now() - stuckSince > 900 ? 40 : 0);
    const dy = ty - state.y + (stuckSince && Date.now() - stuckSince > 900 ? -40 : 0);
    const dist = Math.hypot(tx - state.x, ty - state.y);
    if (dist < close) {
      await releaseSteer(page, mobile);
      return true;
    }
    if (!mobile) {
      const want = {
        d: dx > 10,
        a: dx < -10,
        s: dy > 10,
        w: dy < -10,
      };
      for (const [key, on] of Object.entries(want)) {
        if (on) await page.keyboard.down(key);
        else await page.keyboard.up(key);
      }
      if (dist > 90 && Date.now() - lastDash > 3600) {
        await page.keyboard.press("Shift");
        lastDash = Date.now();
      }
      await page.waitForTimeout(160);
    } else {
      const zone = page.locator("#stick-zone");
      const box = await zone.boundingBox({ timeout: 1000 }).catch(() => null);
      if (!box) {
        await releaseSteer(page, mobile);
        return false;
      }
      const cx = box.x + box.width * 0.38;
      const cy = box.y + box.height * 0.68;
      const mag = Math.hypot(dx, dy) || 1;
      if (!stickHeld) {
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        stickHeld = true;
      }
      await page.mouse.move(cx + (dx / mag) * 42, cy + (dy / mag) * 42, { steps: 2 });
      if (dist > 90 && Date.now() - lastDash > 3600) {
        await page.mouse.up().catch(() => undefined);
        stickHeld = false;
        await page.click("#dash-btn", { timeout: 800, force: true }).catch(() => undefined);
        lastDash = Date.now();
      }
      await page.waitForTimeout(160);
    }
  }
  await releaseSteer(page, mobile);
  const end = await page.evaluate(() => window.__galewake!.getState());
  return end.screen !== "sunk" && Math.hypot(tx - end.x, ty - end.y) < close + 16;
}

async function fireAt(page: Page, mobile: boolean, x: number, y: number): Promise<void> {
  await page.evaluate(({ x, y }) => window.__galewake!.aimAt(x, y), { x, y });
  if (!mobile) {
    const screen = await page.evaluate(({ x, y }) => window.__galewake!.worldToScreen(x, y), { x, y });
    await page.mouse.move(screen.sx, screen.sy);
    await page.keyboard.press(" ");
    return;
  }
  await page.click("#fire-btn", { timeout: 1500, force: true });
}

async function sampleOcean(page: Page): Promise<{ r: number; g: number; b: number }> {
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
    for (let y = Math.floor(height * 0.4); y < Math.floor(height * 0.75); y += 8) {
      for (let x = Math.floor(width * 0.25); x < Math.floor(width * 0.75); x += 8) {
        const i = (y * width + x) * 4;
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
        n += 1;
      }
    }
    return { r: r / n, g: g / n, b: b / n };
  });
}

async function pickPerkIfOpen(page: Page): Promise<boolean> {
  if ((await page.locator("#perk-draft").count()) === 0) return false;
  await page.locator(".perk-card").first().click();
  await page.waitForSelector("#sail-hud", { timeout: 5000 });
  return true;
}

async function runViewport(page: Page, tag: string, mobile: boolean): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await boot(page);
  const title = await page.locator("#title-screen").innerText();
  await page.waitForFunction(() => /1 online|Connecting/.test(document.querySelector("#live-pill")?.textContent || ""), null, {
    timeout: 15000,
  });
  await page.waitForFunction(() => (document.querySelector("#live-pill")?.textContent || "").includes("1 online"), null, {
    timeout: 20000,
  }).catch(() => undefined);
  const liveText = await page.locator("#live-pill").innerText();
  record(tag, {
    id: "honest-online",
    title: "Title shows honest online count",
    pass: title.includes("GALEWAKE") && !title.includes("142") && !liveText.includes("142") && /1 online/.test(liveText),
    detail: `${liveText} | ${title.slice(0, 180)}`,
  });
  if (tag === "desktop") await shot(page, "01_title_honest_online.png");
  if (tag === "mobile") await shot(page, "06_mobile_title.png");

  await page.click("#mp-open");
  await page.waitForSelector("#mp-modal");
  const mp = await page.locator("#mp-modal").innerText();
  record(tag, {
    id: "no-bots",
    title: "Online Sailors lists zero bots",
    pass: mp.includes("Online Sailors") && !mp.includes("[BOT]") && mp.includes("Only you in this sea"),
    detail: mp.slice(0, 280),
  });
  await page.click("#mp-close");

  await page.click("#play-now");
  await page.waitForSelector("#contract-board", { timeout: 20000 });
  const board = await page.locator("#contract-board").innerText();
  record(tag, {
    id: "contracts",
    title: "Harbor board offers 3 contracts",
    pass:
      board.includes("Bounty Hunt") &&
      board.includes("Fort Siege") &&
      board.includes("Relic Salvage") &&
      board.includes("Objective") &&
      board.includes("How to win") &&
      board.includes("Reward"),
    detail: board.slice(0, 240),
  });
  if (tag === "desktop") await shot(page, "02_harbor_contract_board.png");

  await page.click("#contract-bounty");
  await page.waitForSelector("#sail-hud", { timeout: 15000 });
  await page.waitForTimeout(500);
  const harborBox = await page.locator("#harbor-pill").boundingBox();
  const fortsBox = await page.locator("#forts-pill").boundingBox();
  const overlap =
    harborBox && fortsBox
      ? !(
          harborBox.x + harborBox.width < fortsBox.x ||
          fortsBox.x + fortsBox.width < harborBox.x ||
          harborBox.y + harborBox.height < fortsBox.y ||
          fortsBox.y + fortsBox.height < harborBox.y
        )
      : false;
  const shallows = await page.evaluate(() => window.__galewake!.getState());
  record(tag, {
    id: "hud-shallows",
    title: "Sunlit Shallows HUD has no overlap",
    pass: shallows.region === "sunlit_shallows" && !overlap,
    detail: JSON.stringify({ region: shallows.region, overlap, harborBox, fortsBox }),
  });
  if (tag === "desktop") await shot(page, "03_gameplay_sunlit_shallows.png");
  if (tag === "mobile") {
    const zone = page.locator("#stick-zone");
    const box = await zone.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.7);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.55, { steps: 4 });
      await page.waitForTimeout(200);
      await page.mouse.up();
      await shot(page, "06_mobile_gameplay.png");
    } else {
      await shot(page, "06_mobile_gameplay.png");
    }
  }

  const oceanA = await sampleOcean(page);

  await sailToward(page, mobile, 80, 250, 25000);
  await sailToward(page, mobile, 210, 300, 30000);
  const fort = await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal"));
  if (!fort) throw new Error("no fort");
  const afterApproach = await page.evaluate(() => window.__galewake!.getState());
  if (afterApproach.screen === "sunk") throw new Error(`${tag}: ship sank approaching Lantern Watch`);
  if (afterApproach.screen !== "sail" && afterApproach.screen !== "perks") {
    throw new Error(`${tag}: unexpected screen ${afterApproach.screen} before combat`);
  }
  let sawTelegraph = false;
  const hpBefore = (await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal")))?.hp ?? 0;
  for (let i = 0; i < 10; i += 1) {
    const live = await page.evaluate(() => window.__galewake!.getState());
    if (live.screen === "sunk") throw new Error(`${tag}: ship sank during fort combat`);
    if (live.telegraphing) {
      sawTelegraph = true;
      if (mobile) await page.click("#dash-btn", { timeout: 800, force: true }).catch(() => undefined);
      else await page.keyboard.press("Shift");
    }
    const target = await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal"));
    if (!target || target.captured) break;
    await fireAt(page, mobile, target.x, target.y);
    await dodgeThreats(page, mobile);
    await page.waitForTimeout(450);
  }
  const hpAfter = (await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal")))?.hp ?? 0;
  const dmg = (await page.evaluate(() => window.__galewake!.getState())).cannonDamage;
  record(tag, {
    id: "combat-lv1",
    title: "Cannon fire removes real scaled HP",
    pass: hpAfter < hpBefore && dmg >= 16,
    detail: JSON.stringify({ hpBefore, hpAfter, dmg, sawTelegraph }),
  });

  for (let i = 0; i < 36; i += 1) {
    const screen = await page.evaluate(() => window.__galewake!.getState().screen);
    if (screen === "sunk") throw new Error(`${tag}: ship sank before perk draft`);
    if (screen === "perks") break;
    const live = await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal"));
    if (!live || live.captured) break;
    const state = await page.evaluate(() => window.__galewake!.getState());
    if (state.telegraphing) {
      if (mobile) await page.click("#dash-btn", { timeout: 800, force: true }).catch(() => undefined);
      else await page.keyboard.press("Shift");
    }
    await fireAt(page, mobile, live.x, live.y);
    await dodgeThreats(page, mobile);
    await page.waitForTimeout(430);
  }
  await page.waitForSelector("#perk-draft", { timeout: 8000 }).catch(() => undefined);
  const perkVisible = (await page.locator("#perk-draft").count()) > 0;
  if (tag === "desktop" && perkVisible) await shot(page, "04_perk_draft.png");
  if (perkVisible) {
    const patch = page.locator(".perk-card").filter({ hasText: "Emergency Patch" });
    if (await patch.count()) await patch.click();
    else await page.locator(".perk-card").first().click();
  }
  await pickPerkIfOpen(page);
  const afterPerk = await page.evaluate(() => window.__galewake!.getState());
  record(tag, {
    id: "perks",
    title: "Fort conquer opens 3-card perk draft",
    pass: perkVisible && afterPerk.perks.length >= 1,
    detail: JSON.stringify({ perkVisible, perks: afterPerk.perks, sawTelegraph }),
  });

  const conquered = await page.evaluate(() => window.__galewake!.getState().forts.find((fort) => fort.id === "fort:shoal"));
  const crate = await page.evaluate(() => window.__galewake!.lootById("loot:conquer:fort:shoal"));
  if (crate && !crate.taken) {
    await sailToward(page, mobile, crate.x, crate.y, 20000, 5);
    await page.waitForTimeout(500);
  }
  await sailToward(page, mobile, 70, 54, 20000, 5);
  await page.waitForTimeout(300);
  await sailToward(page, mobile, 78, 118, 16000, 5);
  await page.waitForTimeout(300);
  await sailToward(page, mobile, 80, 250, 35000);
  await sailToward(page, mobile, 210, 300, 35000);
  const afterPersistSail = await page.evaluate(() => window.__galewake!.getState());
  if (afterPersistSail.screen === "sunk") throw new Error(`${tag}: ship sank while checking fort persistence`);
  const persisted = await page.evaluate(() => window.__galewake!.getState().forts.find((fort) => fort.id === "fort:shoal"));
  record(tag, {
    id: "persist",
    title: "Conquered fort stays conquered after sailing away",
    pass: Boolean(conquered?.captured) && Boolean(persisted?.captured),
    detail: JSON.stringify({ conquered, persisted }),
  });

  await page.keyboard.press("Escape");
  const beforePause = await page.evaluate(() => window.__galewake!.getState());
  if (beforePause.screen === "sunk") throw new Error(`${tag}: ship sank before pause`);
  await page.waitForSelector("#pause-overlay", { timeout: 4000 });
  const pauseText = await page.locator("#pause-overlay").innerText();
  await page.click("#resume-btn");
  await page.waitForSelector("#sail-hud");
  await page.click("#map-btn");
  await page.waitForSelector("#sea-chart");
  await page.click("#recenter");
  await page.click("#set-waypoint");
  const waypoint = await page.evaluate(() => window.__galewake!.getState().waypoint);
  await page.click("#map-close");
  record(tag, {
    id: "pause-map",
    title: "Pause overlay and map waypoint/recenter work",
    pass: pauseText.includes("Resume") && pauseText.includes("Return to Harbor") && Boolean(waypoint),
    detail: JSON.stringify({ pauseText: pauseText.slice(0, 120), waypoint }),
  });

  const reachedEmber = await sailToward(page, mobile, 470, -400, 90000);
  const ember = await page.evaluate(() => window.__galewake!.getState());
  if (ember.screen === "sunk") throw new Error(`${tag}: ship sank before Ember Caldera`);
  const oceanB = await sampleOcean(page);
  if (tag === "desktop") await shot(page, "03_gameplay_ember_caldera.png");
  await sailToward(page, mobile, 90, 20, 90000);
  await sailToward(page, mobile, -220, -220, 90000);
  const reachedWreck = await sailToward(page, mobile, -430, -400, 110000);
  const wreck = await page.evaluate(() => window.__galewake!.getState());
  if (wreck.screen === "sunk") throw new Error(`${tag}: ship sank before wreckers graveyard`);
  record(tag, {
    id: "regions",
    title: "Sailing reaches distinct region palettes",
    pass:
      reachedEmber &&
      reachedWreck &&
      ember.region === "ember_caldera" &&
      wreck.region === "wreckers_graveyard" &&
      (Math.abs(oceanA.r - oceanB.r) > 6 || Math.abs(oceanA.g - oceanB.g) > 6 || Math.abs(oceanA.b - oceanB.b) > 6),
    detail: JSON.stringify({ reachedEmber, reachedWreck, ember: ember.region, wreck: wreck.region, oceanA, oceanB }),
  });
  await sailToward(page, mobile, -480, -480, 40000, 18);
  const beforeDock = await page.evaluate(() => window.__galewake!.getState());
  if (beforeDock.screen === "sunk") throw new Error(`${tag}: ship sank before banking`);

  const duskStart = Date.now();
  while (Date.now() - duskStart < 170000) {
    const live = await page.evaluate(() => window.__galewake!.getState());
    if (live.screen === "sunk") throw new Error(`${tag}: ship sank while waiting for dusk`);
    if (live.timeOfDay !== "day") break;
    await dodgeThreats(page, mobile);
    const threat = await page.evaluate(() => window.__galewake!.nearestRaiderPos());
    if (threat && Math.hypot(threat.x - live.x, threat.y - live.y) < 140) {
      await fireAt(page, mobile, threat.x, threat.y);
      if (live.galeReady) {
        if (mobile) await page.click("#burst-btn", { timeout: 800, force: true }).catch(() => undefined);
        else await page.keyboard.press("q");
      }
    }
    if (live.hull <= 2) {
      const repair = (live.loot ?? []).find((item) => item.kind === "repair" && Math.hypot(item.x - live.x, item.y - live.y) < 120);
      if (repair) await sailToward(page, mobile, repair.x, repair.y, 8000, 6);
      else await sailToward(page, mobile, -480, -480, 8000, 18);
    }
    await page.waitForTimeout(1000);
  }
  if (tag === "desktop") await shot(page, "05_dusk_banking.png");

  await sailToward(page, mobile, -480, -480, 15000, 18);
  if (!mobile) await page.keyboard.press("e");
  else await page.click("#dock-btn").catch(() => undefined);
  await page.waitForSelector("#harbor-sheet", { timeout: 8000 }).catch(() => undefined);
  const carried = (await page.evaluate(() => window.__galewake!.getState())).unbanked;
  if ((await page.locator("#bank-all").count()) > 0) await page.click("#bank-all");
  await page.waitForTimeout(400);
  const afterBank = await page.evaluate(() => window.__galewake!.getState());
  record(tag, {
    id: "bank",
    title: "Banking carried gold over 200 persists",
    pass: carried > 200 && afterBank.unbanked === 0 && afterBank.banked >= 800 + carried,
    detail: JSON.stringify({ carried, banked: afterBank.banked, unbanked: afterBank.unbanked }),
  });

  const lv1 = afterPerk.cannonDamage;
  if ((await page.locator("#harbor-sheet").count()) > 0) {
    const upgrade = page.locator(".upgrade-card").nth(1).locator("button");
    if (await upgrade.count()) await upgrade.click();
    await expect
      .poll(async () => (await page.evaluate(() => window.__galewake!.getState())).cannonDamage, { timeout: 8000 })
      .toBeGreaterThan(lv1);
    await page.click("#sail-out");
    await page.waitForSelector("#sail-hud", { timeout: 8000 });
  }
  const lv2 = (await page.evaluate(() => window.__galewake!.getState())).cannonDamage;
  record(tag, {
    id: "cannon-upgrade",
    title: "Lv 2 cannons deal more damage than Lv 1",
    pass: lv2 > lv1,
    detail: JSON.stringify({ lv1, lv2 }),
  });

  record(tag, {
    id: "errors",
    title: "Zero console/page errors",
    pass: errors.length === 0,
    detail: errors.join(" | ") || "clean",
  });

  const failed = (scorecards[tag] ?? []).filter((row) => !row.pass);
  expect(failed, failed.map((row) => `${row.title}: ${row.detail}`).join("\n")).toEqual([]);
}

async function openPage(browser: Browser, mobile: boolean): Promise<Page> {
  const context = await browser.newContext({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile,
  });
  return context.newPage();
}

test.describe("behavioral playtest", () => {
  test("desktop 1280x720 human playthrough", async ({ browser }) => {
    const page = await openPage(browser, false);
    await runViewport(page, "desktop", false);
    await page.context().close();
  });

  test("mobile landscape 844x390 human playthrough", async ({ browser }) => {
    const page = await openPage(browser, true);
    await runViewport(page, "mobile", true);
    await page.context().close();
  });

  test("mobile multitouch keeps stick, fire, and dash independent", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await boot(page);
    await page.click("#play-now");
    await page.waitForSelector("#contract-board", { timeout: 20000 });
    await page.click("#contract-bounty");
    await page.waitForSelector("#sail-hud", { timeout: 15000 });
    await page.waitForTimeout(400);

    const stick = await page.locator("#stick-zone").boundingBox();
    const fire = await page.locator("#fire-btn").boundingBox();
    const dash = await page.locator("#dash-btn").boundingBox();
    expect(stick && fire && dash).toBeTruthy();
    const start = await page.evaluate(() => window.__galewake!.getState());
    const cdp = await context.newCDPSession(page);
    const sx = stick!.x + stick!.width * 0.38;
    const sy = stick!.y + stick!.height * 0.68;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: sx, y: sy, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: sx + 36, y: sy - 28, id: 1 }],
    });
    await page.waitForTimeout(280);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: sx + 36, y: sy - 28, id: 1 },
        { x: fire!.x + fire!.width / 2, y: fire!.y + fire!.height / 2, id: 2 },
      ],
    });
    await page.waitForTimeout(80);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [{ x: sx + 36, y: sy - 28, id: 1 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: sx + 36, y: sy - 28, id: 1 },
        { x: dash!.x + dash!.width / 2, y: dash!.y + dash!.height / 2, id: 3 },
      ],
    });
    await page.waitForTimeout(420);
    const mid = await page.evaluate(() => window.__galewake!.getState());
    await shot(page, "c1_mobile_multitouch.png");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    const moved = Math.hypot(mid.x - start.x, mid.y - start.y);
    expect(moved).toBeGreaterThan(20);
    expect(mid.shotsFired ?? 0).toBeGreaterThan(0);
    expect(mid.dashCount ?? 0).toBeGreaterThan(0);
    expect(mid.stickActive).toBe(true);

    const canvas = mid.canvas;
    expect(canvas.width).toBeGreaterThanOrEqual(Math.round(canvas.clientWidth * Math.min(2, canvas.pixelRatio)) - 2);
    expect(canvas.height).toBeGreaterThanOrEqual(Math.round(canvas.clientHeight * Math.min(2, canvas.pixelRatio)) - 2);

    const boxes = await Promise.all(
      ["#hearts", "#objective", "#mp-pill", "#fire-btn", "#dash-btn", "#map-btn"].map(async (sel) => ({
        sel,
        box: await page.locator(sel).boundingBox(),
      })),
    );
    for (const item of boxes) {
      expect(item.box, item.sel).toBeTruthy();
      expect(item.box!.x).toBeGreaterThanOrEqual(-1);
      expect(item.box!.y).toBeGreaterThanOrEqual(-1);
      expect(item.box!.x + item.box!.width).toBeLessThanOrEqual(846);
      expect(item.box!.y + item.box!.height).toBeLessThanOrEqual(392);
    }
    const hearts = boxes.find((item) => item.sel === "#hearts")!.box!;
    const objective = boxes.find((item) => item.sel === "#objective")!.box!;
    const overlap = !(
      hearts.x + hearts.width < objective.x ||
      objective.x + objective.width < hearts.x ||
      hearts.y + hearts.height < objective.y ||
      objective.y + objective.height < hearts.y
    );
    expect(overlap).toBe(false);
    expect(errors, errors.join(" | ")).toEqual([]);
    await context.close();
  });

  test("all 3 contract types are briefed and mechanically distinct", async ({ browser }) => {
    const page = await openPage(browser, false);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await boot(page);
    await page.click("#play-now");
    await page.waitForSelector("#contract-board");
    const board = await page.locator("#contract-board").innerText();
    expect(board).toContain("Objective");
    expect(board).toContain("How to win");
    expect(board).toContain("Reward");

    await page.click("#contract-bounty");
    await page.waitForSelector("#sail-hud");
    await page.waitForSelector("#contract-brief");
    const brief = await page.locator("#contract-brief").innerText();
    expect(brief).toMatch(/Bounty Hunt|Redwake|Sink/i);
    await page.evaluate(() => window.__galewake!.teleport(590, -590));
    await page.waitForTimeout(300);
    await expect(page.locator("#boss-bar")).toBeVisible();
    await expect(page.locator("#contract-beacon")).toBeHidden();
    const bounty = await page.evaluate(() => window.__galewake!.getState());
    expect(bounty.npcs.some((npc) => npc.id === "npc:redwake" && npc.role === "boss")).toBe(true);
    await shot(page, "c1_desktop_bounty_boss.png");

    await page.evaluate(() => window.__galewake!.play());
    await page.waitForSelector("#contract-board");
    await page.click("#contract-siege");
    await page.waitForSelector("#sail-hud");
    await page.evaluate(() => window.__galewake!.teleport(-680, 540));
    await page.waitForTimeout(300);
    const siege = await page.evaluate(() => window.__galewake!.getState());
    expect(siege.kegs.filter((keg) => keg.fortId === "fort:storm" && keg.alive).length).toBe(3);
    const kegBoxes = siege.kegs.filter((keg) => keg.fortId === "fort:storm");
    expect(kegBoxes.every((keg) => Math.hypot(keg.x + 700, keg.y - 560) > 28)).toBe(true);
    expect(await page.locator("#contract-beacon").count()).toBe(1);
    await shot(page, "c1_desktop_fort_siege.png");

    await page.evaluate(() => window.__galewake!.play());
    await page.waitForSelector("#contract-board");
    await page.click("#contract-salvage");
    await page.waitForSelector("#sail-hud");
    await expect(page.locator("#salvage-pill")).toContainText("0/3");
    const relic = (await page.evaluate(() => window.__galewake!.getState())).relics.find((item) => item.id === "relic:wreck-1");
    expect(relic).toBeTruthy();
    await page.evaluate(({ x, y }) => window.__galewake!.teleport(x, y), { x: relic!.x, y: relic!.y });
    await page.waitForTimeout(2200);
    const salvage = await page.evaluate(() => window.__galewake!.getState());
    expect(salvage.contract?.progress ?? 0).toBeGreaterThanOrEqual(1);
    await expect(page.locator("#salvage-pill")).toContainText("1/3");
    await shot(page, "c1_desktop_relic_salvage.png");
    expect(errors, errors.join(" | ")).toEqual([]);
    await page.context().close();
  });

  test("world density, region palettes, perk draft, and banking stay honest", async ({ browser }) => {
    const page = await openPage(browser, false);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await boot(page);
    await page.click("#play-now");
    await page.waitForSelector("#contract-board");
    await page.click("#contract-bounty");
    await page.waitForSelector("#sail-hud");
    const spawn = await page.evaluate(() => window.__galewake!.getState());
    expect(spawn.nearby.loot).toBeGreaterThan(6);
    expect(spawn.nearby.npcs).toBeGreaterThan(8);
    expect(spawn.nearby.landmarks).toBeGreaterThan(8);
    expect(spawn.nearby.birds).toBeGreaterThan(8);
    const palettes = await page.evaluate(() => window.__galewake!.sampleRegions());
    expect(new Set(palettes.map((region) => region.shallow)).size).toBe(5);

    await page.evaluate(() => window.__galewake!.teleport(210, 160));
    await page.evaluate(() => window.__galewake!.clearShield());
    for (let i = 0; i < 20; i += 1) {
      const fort = await page.evaluate(() => window.__galewake!.getState().forts.find((item) => item.id === "fort:shoal"));
      if (!fort || fort.captured) break;
      await page.evaluate(({ x, y }) => window.__galewake!.aimAt(x, y), { x: fort.x, y: fort.y });
      await page.keyboard.press(" ");
      await page.waitForTimeout(280);
    }
    await page.waitForSelector("#perk-draft", { timeout: 8000 });
    await page.locator(".perk-card").first().click();
    await page.waitForSelector("#sail-hud");
    const afterPerk = await page.evaluate(() => window.__galewake!.getState());
    expect(afterPerk.perks.length).toBeGreaterThan(0);

    await page.evaluate(() => {
      const state = window.__galewake!.getState();
      if (state.unbanked < 220) {
        /* density crates plus fort vault should already exceed 200 after conquer */
      }
    });
    await page.evaluate(() => window.__galewake!.teleport(78, 118));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__galewake!.teleport(0, 18));
    await page.keyboard.press("e");
    await page.waitForSelector("#harbor-sheet", { timeout: 8000 });
    const carried = (await page.evaluate(() => window.__galewake!.getState())).unbanked;
    expect(carried).toBeGreaterThan(200);
    await page.click("#bank-all");
    await page.waitForTimeout(300);
    const banked = await page.evaluate(() => window.__galewake!.getState());
    expect(banked.unbanked).toBe(0);
    expect(banked.banked).toBeGreaterThan(800);
    expect(errors, errors.join(" | ")).toEqual([]);
    await page.context().close();
  });

  test.afterAll(() => {
    fs.writeFileSync(path.join(ARTIFACTS, "behavioral-scorecard.json"), JSON.stringify(scorecards, null, 2));
  });
});

