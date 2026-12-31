import { test } from "@playwright/test";
import { dockIsland, startVoyage } from "./helpers";

// Frame-time probe for CI only (PERF_PROBE=1). Prints where an island frame's time goes.
test.skip(!process.env.PERF_PROBE, "perf probe runs only when PERF_PROBE=1");

type G = { loop: { actualFps: number; delta: number }; scene: { getScene: (k: string) => any } };

async function measure(page: import("@playwright/test").Page, label: string, ms = 2500): Promise<void> {
  const r = await page.evaluate(async (span) => {
    type Ev = { on: (n: string, f: () => void) => void; off: (n: string, f: () => void) => void };
    const game = (window as unknown as { __galewakeGame: G & { events: Ev } }).__galewakeGame;
    const active = (window as unknown as { __galewake?: { scene?: string } }).__galewake?.scene ?? "island";
    const scene = game.scene.getScene(active);
    let upd = 0;
    let ren = 0;
    let frames = 0;
    let a = 0;
    let b = 0;
    const onStep = () => (a = performance.now());
    const onPost = () => (upd += performance.now() - a);
    const onPre = () => (b = performance.now());
    const onRen = () => {
      ren += performance.now() - b;
      frames += 1;
    };
    game.events.on("step", onStep);
    game.events.on("poststep", onPost);
    game.events.on("prerender", onPre);
    game.events.on("postrender", onRen);
    const t0 = performance.now();
    await new Promise((res) => setTimeout(res, span));
    const wall = performance.now() - t0;
    game.events.off("step", onStep);
    game.events.off("poststep", onPost);
    game.events.off("prerender", onPre);
    game.events.off("postrender", onRen);
    const kinds: Record<string, number> = {};
    for (const c of scene.children.list as Array<{ type: string; visible: boolean }>) {
      const k = c.type + (c.visible ? "" : "(hidden)");
      kinds[k] = (kinds[k] ?? 0) + 1;
    }
    const n = Math.max(1, frames);
    return { frameMs: wall / n, updateMs: upd / n, renderMs: ren / n, frames, kinds };
  }, ms);
  console.log(`PERF ${label}: frame ${r.frameMs.toFixed(1)} ms, update ${r.updateMs.toFixed(1)} ms, render ${r.renderMs.toFixed(1)} ms, frames ${r.frames}, objects ${JSON.stringify(r.kinds)}`);
}

async function hide(page: import("@playwright/test").Page, what: string): Promise<void> {
  await page.evaluate((w) => {
    const game = (window as unknown as { __galewakeGame: G }).__galewakeGame;
    const active = (window as unknown as { __galewake?: { scene?: string } }).__galewake?.scene ?? "island";
    const scene = game.scene.getScene(active);
    for (const c of scene.children.list as Array<{ type: string; texture?: { key: string }; setVisible: (v: boolean) => void }>) {
      if (w === "tilemap" && (c.type.startsWith("Tilemap") || c.type === "TileSprite")) c.setVisible(false);
      if (w === "graphics" && c.type === "Graphics") c.setVisible(false);
      if (w === "images" && (c.type === "Image" || c.type === "Sprite")) c.setVisible(false);
      if (w === "text" && c.type === "Text") c.setVisible(false);
    }
  }, what);
}

test("island frame-time probe", async ({ page }) => {
  test.setTimeout(240_000);
  await startVoyage(page);
  await measure(page, "sea all");
  for (const what of ["tilemap", "graphics", "text", "images"]) {
    await hide(page, what);
    await measure(page, `sea no ${what} (cumulative)`);
  }
  for (const id of ["lantern-quay", "iron-spire"]) {
    await page.evaluate(() => window.__galewake?.newVoyage());
    await page.waitForTimeout(500);
    await dockIsland(page, id);
    await measure(page, `${id} all`);
    await hide(page, "tilemap");
    await measure(page, `${id} no tilemap`);
    await hide(page, "graphics");
    await measure(page, `${id} no tilemap+graphics`);
    await hide(page, "text");
    await measure(page, `${id} no tilemap+graphics+text`);
    await hide(page, "images");
    await measure(page, `${id} nothing but HUD`);
  }
});
