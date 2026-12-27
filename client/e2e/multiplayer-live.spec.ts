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

async function waitLive(page: Page, count: number): Promise<string> {
  await page.waitForFunction(
    (want) => {
      const text = document.querySelector("#live-pill")?.textContent || "";
      return text.includes(`${want} online`);
    },
    count,
    { timeout: 20000 },
  );
  return page.locator("#live-pill").innerText();
}

test("two real clients show 2 online and share ship movement", async ({ browser }: { browser: Browser }) => {
  const errors: string[] = [];
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ctxB = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  for (const page of [a, b]) {
    page.on("pageerror", (err) => errors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
  }

  await boot(a);
  const soloA = await waitLive(a, 1);
  expect(soloA).toMatch(/1 online/);

  await boot(b);
  const liveA = await waitLive(a, 2);
  const liveB = await waitLive(b, 2);
  expect(liveA).toContain("2 online");
  expect(liveB).toContain("2 online");

  await a.click("#mp-open");
  await b.click("#mp-open");
  await a.waitForSelector("#mp-modal");
  await b.waitForSelector("#mp-modal");
  const modalA = await a.locator("#mp-modal").innerText();
  const modalB = await b.locator("#mp-modal").innerText();
  expect(modalA).toContain("Online Sailors");
  expect(modalB).toContain("Online Sailors");
  expect(modalA).toContain("2 online");
  expect(modalB).toContain("2 online");
  expect(modalA).not.toContain("Only you in this sea");
  expect(modalB).not.toContain("Only you in this sea");
  const rowsA = await a.locator("#mp-modal .sailor-row").count();
  const rowsB = await b.locator("#mp-modal .sailor-row").count();
  expect(rowsA).toBeGreaterThanOrEqual(2);
  expect(rowsB).toBeGreaterThanOrEqual(2);
  expect(modalA).toMatch(/@sailor_[a-z0-9]+/i);
  expect(modalB).toMatch(/@sailor_[a-z0-9]+/i);
  const handlesA = [...modalA.matchAll(/@sailor_[a-z0-9]+/gi)].map((match) => match[0].toLowerCase());
  const handlesB = [...modalB.matchAll(/@sailor_[a-z0-9]+/gi)].map((match) => match[0].toLowerCase());
  expect(new Set(handlesA).size).toBeGreaterThanOrEqual(2);
  expect(new Set(handlesB).size).toBeGreaterThanOrEqual(2);

  await a.screenshot({ path: path.join(ARTIFACTS, "c1_multiplayer_two_clients.png"), fullPage: true });
  await a.click("#mp-close");
  await b.click("#mp-close");

  await a.click("#play-now");
  await b.click("#play-now");
  await a.waitForSelector("#contract-board", { timeout: 20000 });
  await b.waitForSelector("#contract-board", { timeout: 20000 });
  await a.click("#contract-bounty");
  await b.click("#contract-bounty");
  await a.waitForSelector("#sail-hud", { timeout: 15000 });
  await b.waitForSelector("#sail-hud", { timeout: 15000 });

  const before = await b.evaluate(() => window.__galewake!.getState());
  await a.evaluate(() => window.__galewake!.teleport(180, 140));
  await a.waitForTimeout(800);
  await expect
    .poll(async () => {
      const state = await b.evaluate(() => window.__galewake!.getState());
      return state.remotes?.length ?? 0;
    }, { timeout: 12000 })
    .toBeGreaterThan(0);

  const after = await b.evaluate(() => {
    const state = window.__galewake!.getState();
    return { remotes: state.remotes, live: state.live, x: state.x, y: state.y };
  });
  expect(after.live).toBeGreaterThanOrEqual(2);
  expect((after.remotes ?? []).length).toBeGreaterThan(0);
  expect(before.x).not.toBeUndefined();
  expect(errors, errors.join(" | ")).toEqual([]);

  await ctxA.close();
  await ctxB.close();
});
