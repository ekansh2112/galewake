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
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#title-screen", { timeout: 20000 });
  await page.waitForFunction(() => window.__galewakeReady, null, { timeout: 25000 });
}

async function enterSea(page: Page): Promise<void> {
  await page.click("#play-now");
  await page.waitForSelector("#sail-hud", { timeout: 20000 });
  await page.waitForFunction(() => window.__galewake, null, { timeout: 20000 });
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
}

async function sampleOcean(page: Page): Promise<{
  avg: { r: number; g: number; b: number; l: number };
  navyShare: number;
  diagStripe: number;
}> {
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
    let navy = 0;
    const lum = (i: number) => 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    for (let y = Math.floor(height * 0.35); y < Math.floor(height * 0.8); y += 6) {
      for (let x = Math.floor(width * 0.2); x < Math.floor(width * 0.8); x += 6) {
        const i = (y * width + x) * 4;
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
        n += 1;
        if (data[i]! < 18 && data[i + 1]! < 90 && data[i + 2]! < 130) navy += 1;
      }
    }
    let diag = 0;
    let axis = 0;
    let samples = 0;
    for (let y = Math.floor(height * 0.4); y < Math.floor(height * 0.7); y += 8) {
      for (let x = Math.floor(width * 0.25); x < Math.floor(width * 0.7); x += 8) {
        const i = (y * width + x) * 4;
        const d = ((y + 10) * width + (x + 10)) * 4;
        const h = (y * width + (x + 10)) * 4;
        diag += Math.abs(lum(i) - lum(d));
        axis += Math.abs(lum(i) - lum(h));
        samples += 1;
      }
    }
    return {
      avg: { r: r / n, g: g / n, b: b / n, l: (0.2126 * r + 0.7152 * g + 0.0722 * b) / n },
      navyShare: navy / n,
      diagStripe: samples ? diag / samples - axis / samples : 0,
    };
  });
}

function contrastRatio(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = (c: { r: number; g: number; b: number }) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const l1 = L(a);
  const l2 = L(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

async function holdSteer(page: Page, mobile: boolean, dir: "forward" | "left" | "right" | "back", ms: number): Promise<void> {
  if (!mobile) {
    const key = dir === "forward" ? "w" : dir === "back" ? "s" : dir === "left" ? "a" : "d";
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
    return;
  }
  const stick = page.locator("#stick-zone");
  const box = await stick.boundingBox();
  if (!box) throw new Error("thumbstick missing");
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = dir === "left" ? -42 : dir === "right" ? 42 : 0;
  const dy = dir === "forward" ? -42 : dir === "back" ? 42 : 0;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

async function triggerDash(page: Page, mobile: boolean): Promise<void> {
  if (mobile) await page.click("#dash-btn");
  else await page.keyboard.press("Shift");
}

function headingDelta(a: number, b: number): number {
  let d = Math.abs(b - a) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

async function runViewport(page: Page, tag: string, mobile: boolean): Promise<void> {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await boot(page);
  const title = await page.locator("#title-screen").innerText();
  const desktopCopy = /WASD|Arrows/.test(title) && /Mouse/.test(title);
  const mobileCopy = /Thumbstick/.test(title) && /FIRE/.test(title);
  record(tag, {
    id: "ftue-title",
    title: "Title controls match device",
    pass: title.includes("HOW TO PLAY") && title.includes("MULTIPLAYER") && (mobile ? mobileCopy && !desktopCopy : desktopCopy && !mobileCopy),
    detail: title.slice(0, 280),
  });
  if (tag === "desktop") await shot(page, "v6_title_desktop.png");

  await page.click("#mp-open");
  await page.waitForSelector("#mp-modal");
  const titleMp = await page.locator("#mp-modal").innerText();
  record(tag, {
    id: "mp-title",
    title: "Title Multiplayer panel",
    pass:
      titleMp.includes("Room") &&
      titleMp.includes("Copy Invite Link") &&
      titleMp.includes("Online Sailors") &&
      (titleMp.includes("Connected") || titleMp.includes("Offline") || titleMp.includes("Reconnecting")),
    detail: titleMp.slice(0, 280),
  });
  await page.click("#mp-close");

  await enterSea(page);
  const pillVisible = await page.locator("#controls-pill").isVisible();
  record(tag, {
    id: "ftue-pill",
    title: "First-play controls banner",
    pass: pillVisible,
    detail: pillVisible ? "banner visible" : "banner missing",
  });
  await page.click("#controls-btn");
  await page.waitForSelector("#controls-overlay");
  const guideOpen = await page.locator("#controls-overlay").innerText();
  await page.click("#controls-close");
  const guideClosed = (await page.locator("#controls-overlay").count()) === 0;
  record(tag, {
    id: "ftue-help",
    title: "HUD ? Controls opens and closes",
    pass: guideOpen.includes("Steer") && guideClosed,
    detail: guideOpen.slice(0, 180),
  });

  await page.waitForTimeout(250);
  const ocean = await sampleOcean(page);
  record(tag, {
    id: "ocean",
    title: "Sunlit Variant A turquoise ocean",
    pass: ocean.avg.b > 130 && ocean.avg.g > 115 && ocean.avg.r < 80 && ocean.avg.l > 95 && ocean.navyShare < 0.12 && ocean.diagStripe < 18,
    detail: JSON.stringify(ocean),
  });
  if (tag === "desktop") await shot(page, "v6_gameplay_sunlit.png");

  const before = await page.evaluate(() => window.__galewake!.getState());
  if (mobile) {
    const stick = page.locator("#stick-zone");
    const box = await stick.boundingBox();
    if (!box) throw new Error("thumbstick missing");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 - 28, { steps: 6 });
    await page.waitForTimeout(520);
    await page.mouse.up();
  } else {
    await page.keyboard.down("d");
    await page.keyboard.down("w");
    await page.waitForTimeout(520);
    await page.keyboard.up("w");
    await page.keyboard.up("d");
  }
  const cruising = await page.evaluate(() => window.__galewake!.getState());
  const cruiseDist = Math.hypot(cruising.x - before.x, cruising.y - before.y);
  if (!mobile) {
    await page.keyboard.down("w");
  }
  await triggerDash(page, mobile);
  await page.waitForTimeout(160);
  const dashed = await page.evaluate(() => window.__galewake!.getState());
  const dashReadyCss = await page.locator("#dash-btn").evaluate((el) => getComputedStyle(el).getPropertyValue("--ready"));
  if (!mobile) await page.keyboard.up("w");
  record(tag, {
    id: "pace",
    title: "Snappy sail + dash surge",
    pass: cruiseDist > 6 && cruising.speed > 12 && dashed.dashReady === false && dashed.speed > 28 && Number(dashReadyCss || "1") < 0.98,
    detail: JSON.stringify({ cruiseDist, cruiseSpeed: cruising.speed, dashSpeed: dashed.speed, dashReady: dashed.dashReady, dashReadyCss }),
  });

  const loot = await page.evaluate(() => window.__galewake!.nearestLoot());
  if (!loot) throw new Error("no loot");
  await page.evaluate(({ x, y }) => window.__galewake!.teleport(x + 13.5, y), loot);
  await page.waitForTimeout(400);
  const far = await page.evaluate((id) => window.__galewake!.lootById(id), loot.id);
  const farMoved = far ? Math.hypot(far.x - loot.x, far.y - loot.y) : 99;
  const goldBefore = (await page.evaluate(() => window.__galewake!.getState())).unbanked;
  await page.evaluate(({ x, y }) => window.__galewake!.teleport(x + 3.2, y), loot);
  await page.waitForTimeout(280);
  const goldAfter = await page.evaluate(() => window.__galewake!.getState());
  const collected = await page.evaluate((id) => window.__galewake!.lootById(id), loot.id);
  record(tag, {
    id: "magnet",
    title: "No cross-screen magnet; close pickup works",
    pass:
      farMoved < 0.6 &&
      collected?.taken === true &&
      goldAfter.unbanked > goldBefore &&
      goldAfter.floaters.some((text) => text.includes("g")),
    detail: JSON.stringify({ farMoved, goldBefore, goldAfter: goldAfter.unbanked, pickup: goldAfter.pickupRange, floaters: goldAfter.floaters }),
  });

  const headingA = (await page.evaluate(() => window.__galewake!.getState())).heading;
  const radarA = await page.locator("#radar").getAttribute("data-rotation");
  await holdSteer(page, mobile, "left", 780);
  const headingB = (await page.evaluate(() => window.__galewake!.getState())).heading;
  const radarB = await page.locator("#radar").getAttribute("data-rotation");
  const turn = headingDelta(headingA, headingB);
  record(tag, {
    id: "radar",
    title: "Minimap arrow follows heading",
    pass: turn >= Math.PI / 2 - 0.15 && radarA !== radarB,
    detail: JSON.stringify({ headingA, headingB, radarA, radarB, turn }),
  });

  await page.evaluate(() => window.__galewake!.clearShield());
  const fort = await page.evaluate(() => window.__galewake!.nearestFortPos());
  if (!fort) throw new Error("no fort streamed");
  await page.evaluate(({ x, y }) => window.__galewake!.teleport(x + 68, y + 6), fort);
  const hullBefore = (await page.evaluate(() => window.__galewake!.getState())).hull;
  await page.waitForFunction(() => window.__galewake!.getState().telegraphing, null, { timeout: 8000 });
  const telegraphSeen = await page.evaluate(() => window.__galewake!.getState().telegraphing);
  await page.waitForFunction(() => window.__galewake!.getState().enemyShots > 0, null, { timeout: 4000 });
  const combat = await page.evaluate(() => window.__galewake!.getState());
  const oceanRgb = { r: ocean.avg.r, g: ocean.avg.g, b: ocean.avg.b };
  const sampledBullet = await page.evaluate(() => {
    const src = document.querySelector("#sea") as HTMLCanvasElement;
    const copy = document.createElement("canvas");
    copy.width = src.width;
    copy.height = src.height;
    const ctx = copy.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, copy.width, copy.height);
    let best = { r: 255, g: 244, b: 194, score: 0 };
    let crimson = 0;
    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4;
        const r = data[i]!;
        const g = data[i + 1]!;
        const b = data[i + 2]!;
        if (r > 170 && g < 120 && b < 110) crimson += 1;
        const warm = r > 200 && g > 160 && b < 210;
        const score = r + g - b;
        if (warm && score > best.score) best = { r, g, b, score };
      }
    }
    return { best, crimson };
  });
  const bulletContrast = Math.max(
    contrastRatio({ r: 255, g: 59, b: 48 }, oceanRgb),
    contrastRatio({ r: 255, g: 224, b: 102 }, oceanRgb),
    contrastRatio({ r: 255, g: 244, b: 194 }, oceanRgb),
    contrastRatio(sampledBullet.best, oceanRgb),
  );
  await holdSteer(page, mobile, "forward", 80);
  await triggerDash(page, mobile);
  await page.waitForTimeout(900);
  const afterDodge = await page.evaluate(() => window.__galewake!.getState());
  await page.waitForTimeout(2100);
  const recovered = await page.evaluate(() => window.__galewake!.getState());
  record(tag, {
    id: "combat",
    title: "Telegraph, contrast, recovery, dodge",
    pass:
      telegraphSeen &&
      combat.lastTelegraphDuration >= 500 &&
      bulletContrast >= 3 &&
      sampledBullet.crimson > 0 &&
      recovered.lastReloadMs >= 2000 &&
      (recovered.lastVolleyGap === 0 || recovered.lastVolleyGap >= 2000) &&
      afterDodge.hull >= hullBefore,
    detail: JSON.stringify({
      telegraphSeen,
      lastTelegraphDuration: combat.lastTelegraphDuration,
      bulletContrast,
      sampledBullet,
      lastReloadMs: recovered.lastReloadMs,
      lastVolleyGap: recovered.lastVolleyGap,
      hullBefore,
      hullAfter: afterDodge.hull,
    }),
  });

  const fortNow = await page.evaluate(() => window.__galewake!.nearestFortPos());
  if (!fortNow) throw new Error("fort missing for raid");
  await page.evaluate(({ x, y }) => window.__galewake!.teleport(x + 34, y), fortNow);
  for (let i = 0; i < 22; i += 1) {
    const live = await page.evaluate(() => window.__galewake!.nearestFortPos());
    if (!live || live.captured) break;
    await page.evaluate(({ x, y }) => window.__galewake!.aimAt(x, y), live);
    const screen = await page.evaluate(({ x, y }) => window.__galewake!.worldToScreen(x, y), live);
    await page.mouse.move(screen.sx, screen.sy);
    if (mobile) await page.click("#fire-btn");
    else await page.keyboard.press(" ");
    await page.waitForTimeout(430);
  }
  const conquered = await page.evaluate(() => window.__galewake!.getState());
  const hud = await page.evaluate(() => window.__galewake!.getHud());
  const fortsHud = await page.locator("#forts-pill").innerText();
  const standing = conquered.forts.find((item) => item.captured);
  record(tag, {
    id: "conquer",
    title: "Fort stays standing and flips conquered",
    pass:
      Boolean(standing?.visible) &&
      conquered.conqueredVisible &&
      conquered.fortsConquered >= 1 &&
      fortsHud.includes("Forts Conquered") &&
      hud.chart.forts.some((f) => f.captured) &&
      conquered.loot.length > 0,
    detail: JSON.stringify({
      conqueredVisible: conquered.conqueredVisible,
      fortsConquered: conquered.fortsConquered,
      fortsHud,
      standing,
      loot: conquered.loot.length,
    }),
  });
  if (tag === "desktop") await shot(page, "v6_fort_conquered.png");

  const sailed: { band: string; biome: string }[] = [];
  for (const sample of [
    { band: "0-280", x: 140, y: 20 },
    { band: "280-650", x: 460, y: -40 },
    { band: "650-1050", x: 860, y: 80 },
    { band: "1050+", x: 1280, y: -120 },
  ]) {
    await page.evaluate(({ x, y }) => window.__galewake!.teleport(x, y), sample);
    await page.waitForTimeout(180);
    const state = await page.evaluate(() => window.__galewake!.getState());
    sailed.push({ band: sample.band, biome: state.biomeName });
  }
  const biomes = await page.evaluate(() => window.__galewake!.sampleBiomes());
  const names = new Set(biomes.map((row) => row.biome));
  const empty = biomes.reduce((sum, row) => sum + row.emptyBoats, 0) + conquered.emptyBoats;
  record(tag, {
    id: "biomes",
    title: "Four biomes and zero empty rowboats",
    pass:
      names.size === 4 &&
      empty === 0 &&
      biomes.every((row) => row.islands > 0) &&
      sailed.map((row) => row.biome).join("|") ===
        "Sunlit Shoals|Redwake Archipelago|Emerald Atolls|Iron Bastion Reach",
    detail: JSON.stringify({ biomes, sailed, empty }),
  });

  await page.click("#mp-pill");
  await page.waitForSelector("#mp-modal");
  const hudMp = await page.locator("#mp-modal").innerText();
  record(tag, {
    id: "mp-hud",
    title: "HUD Multiplayer panel with BOT tags",
    pass:
      hudMp.includes("Copy Invite Link") &&
      hudMp.includes("[BOT]") &&
      (hudMp.includes("Connected") || hudMp.includes("Offline") || hudMp.includes("Reconnecting")),
    detail: hudMp.slice(0, 320),
  });
  if (tag === "desktop") await shot(page, "v6_multiplayer_modal.png");
  await page.click("#mp-close");

  await page.evaluate(() => window.__galewake!.grantCarried(160));
  const banked = (await page.evaluate(() => window.__galewake!.getState())).banked;
  await page.evaluate(() => window.__galewake!.forceSink());
  await page.waitForSelector("#sunk-sheet", { timeout: 4000 });
  const sunk = await page.locator("#sunk-sheet").innerText();
  if (tag === "desktop") await shot(page, "v6_respawn_sheet.png");
  const t0 = Date.now();
  await page.click("#sail-again");
  await page.waitForSelector("#sail-hud", { timeout: 2000 });
  const restored = await page.evaluate(() => window.__galewake!.getState());
  const restoreMs = Date.now() - t0;
  const beforeMove = restored;
  await holdSteer(page, mobile, "right", 280);
  const afterMove = await page.evaluate(() => window.__galewake!.getState());
  record(tag, {
    id: "sink",
    title: "Sink sheet gold attribution and fast respawn",
    pass:
      sunk.includes("BANKED GOLD SAFE") &&
      sunk.includes("CARRIED GOLD LOST") &&
      sunk.includes("100% kept") &&
      sunk.includes("dropped at sea") &&
      restored.shieldMs > 0 &&
      restoreMs < 2000 &&
      restored.banked === banked &&
      Math.hypot(afterMove.x - beforeMove.x, afterMove.y - beforeMove.y) > 1.2,
    detail: JSON.stringify({ sunk: sunk.slice(0, 320), restoreMs, shieldMs: restored.shieldMs, banked }),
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

  test.afterAll(() => {
    fs.writeFileSync(path.join(ARTIFACTS, "behavioral-scorecard.json"), JSON.stringify(scorecards, null, 2));
  });
});
