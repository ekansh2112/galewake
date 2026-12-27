import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const FRONTEND = process.env.GALEWAKE_URL || "http://127.0.0.1:4173";
const API = process.env.VITE_API_URL || "http://127.0.0.1:8000";
const ARTIFACTS = process.env.GALEWAKE_ARTIFACTS || "/opt/cursor/artifacts";
const HANDLE = "kairo";

fs.mkdirSync(ARTIFACTS, { recursive: true });

function fail(message) {
  throw new Error(message);
}

async function shot(page, name) {
  const dest = path.join(ARTIFACTS, name);
  await page.screenshot({ path: dest, fullPage: true });
  return dest;
}

async function api(pathname, init) {
  const response = await fetch(`${API}${pathname}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { ok: response.ok, status: response.status, json };
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-gpu"],
});

const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (err) => errors.push(String(err)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.goto(FRONTEND, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });

await page.waitForSelector("#handle-input", { timeout: 15000 });
await page.fill("#handle-input", HANDLE);
await page.getByRole("button", { name: "SET SAIL AS GUEST" }).click();
await page.waitForSelector("text=HOME PORT", { timeout: 15000 });
await page.waitForFunction(() => window.__galewakeReady && window.__galewake, null, { timeout: 15000 });
await page.waitForFunction(() => window.__galewakeHarbor?.synced === true, null, { timeout: 20000 });
await shot(page, "e2e_home_port.png");

await page.getByRole("button", { name: "SET SAIL!" }).click();
await page.waitForSelector("#sail-hud", { state: "visible", timeout: 10000 });
await page.waitForTimeout(800);
const labels = await page.evaluate(() => window.__galewake.getBoatLabels());
const lowered = labels.map((label) => label.toLowerCase());
if (lowered.filter((label) => label === "@kairo").length !== 1) {
  fail(`Duplicate or missing @kairo labels: ${labels.join(", ")}`);
}
if (new Set(lowered).size !== lowered.length) {
  fail(`Boat labels are not unique: ${labels.join(", ")}`);
}
await shot(page, "e2e_desktop_gameplay.png");

await page.evaluate(() => window.__galewake.discoverObservatory());
await page.waitForSelector("text=PLANT BEACON", { timeout: 10000 });
const discoveryName = await page.locator(".modal h2").innerText();
if (/\d/.test(discoveryName) || /Observatory \d/.test(discoveryName)) {
  fail(`Island name is not poetic: ${discoveryName}`);
}
await shot(page, "e2e_discovery.png");
await page.getByRole("button", { name: "PLANT BEACON & CLAIM" }).click();
await page.waitForTimeout(600);

const token = await page.evaluate(() => localStorage.getItem("galewake.token"));
if (!token) fail("Guest JWT missing after harbor sync");
let planted = null;
for (let i = 0; i < 20; i += 1) {
  const world = await api("/api/world/current");
  if (!world.ok) fail("world/current failed");
  planted = (world.json.discoveries || []).find((row) => row.island_name === discoveryName);
  if (planted) break;
  await page.waitForTimeout(250);
}
if (!planted) fail(`Chart Beacon for ${discoveryName} was not persisted`);

await page.getByRole("button", { name: "Home Port" }).click();
await page.waitForSelector("text=HOME PORT", { timeout: 10000 });

let meBefore = null;
for (let i = 0; i < 20; i += 1) {
  meBefore = await api("/api/me", { headers: { Authorization: `Bearer ${token}` } });
  if (meBefore.ok && meBefore.json.banked_gold > 800) break;
  await page.waitForTimeout(250);
}
if (!meBefore?.ok) fail("/api/me failed after banking");
const goldBefore = meBefore.json.banked_gold;
if (goldBefore <= 800) fail(`Banked Gold did not increase: ${goldBefore}`);

const wingBefore = meBefore.json.upgrades.wing;
const wingCost = 150 * wingBefore;
await page.locator(".module").filter({ hasText: "Wing Rigging" }).locator("button").click();
let meAfter = null;
for (let i = 0; i < 20; i += 1) {
  meAfter = await api("/api/me", { headers: { Authorization: `Bearer ${token}` } });
  if (meAfter.ok && meAfter.json.upgrades.wing === wingBefore + 1) break;
  await page.waitForTimeout(250);
}
if (meAfter.json.banked_gold !== goldBefore - wingCost) {
  fail(`Upgrade did not deduct ${wingCost}G: ${goldBefore} -> ${meAfter.json.banked_gold}`);
}
if (meAfter.json.upgrades.wing !== wingBefore + 1) {
  fail(`Wing Rigging did not upgrade: ${JSON.stringify(meAfter.json.upgrades)}`);
}

await page.getByRole("button", { name: "🏆 Ranks" }).click();
await page.waitForSelector("text=GALEWAKE RANKS", { timeout: 10000 });
await page.waitForTimeout(800);
const board = await api("/api/leaderboard?tab=weekly");
const handles = (board.json.rows || []).map((row) => row.handle);
if (!handles.includes("@kairo")) fail(`Weekly leaderboard missing @kairo: ${handles.join(", ")}`);
const ranksText = await page.locator("body").innerText();
if (!ranksText.includes("@kairo")) fail("Leaderboard modal did not show @kairo");
await shot(page, "e2e_leaderboard.png");

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
mobile.on("pageerror", (err) => errors.push(String(err)));
await mobile.goto(FRONTEND, { waitUntil: "networkidle" });
await mobile.evaluate(() => {
  localStorage.clear();
});
await mobile.reload({ waitUntil: "networkidle" });
await mobile.fill("#handle-input", HANDLE);
await mobile.getByRole("button", { name: "SET SAIL AS GUEST" }).click();
await mobile.waitForSelector("text=HOME PORT", { timeout: 15000 });
await mobile.getByRole("button", { name: "SET SAIL!" }).click();
await mobile.waitForSelector("#sail-hud", { state: "visible", timeout: 10000 });
await mobile.waitForTimeout(800);
const mobileLabels = await mobile.evaluate(() => window.__galewake.getBoatLabels());
if (mobileLabels.filter((label) => label.toLowerCase() === "@kairo").length !== 1) {
  fail(`Mobile duplicate @kairo: ${mobileLabels.join(", ")}`);
}
await shot(mobile, "e2e_mobile_gameplay.png");

if (errors.length) fail(`Console/page errors:\n${errors.join("\n")}`);

console.log(JSON.stringify({
  ok: true,
  discoveryName,
  goldBefore,
  goldAfter: meAfter.json.banked_gold,
  labels,
  mobileLabels,
  screenshots: [
    "e2e_desktop_gameplay.png",
    "e2e_mobile_gameplay.png",
    "e2e_home_port.png",
    "e2e_discovery.png",
    "e2e_leaderboard.png",
  ],
}, null, 2));

await browser.close();
