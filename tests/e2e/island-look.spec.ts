import { expect, test, type Page } from "@playwright/test";
import { ISLANDS, collectErrors, dockIsland, shot, startVoyage } from "./helpers";
import { getIslandLayout } from "../../src/core/islandLayout";

// Island look review: screenshots of every island's town, wilds and camp, plus frame time.
// Art and ambience only; gameplay is covered by the other specs.

async function placeAt(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(([px, py]) => window.__galewake?.placeAt(px!, py!), [x, y]);
  await page.waitForTimeout(700);
}

async function frameMs(page: Page, span = 2000): Promise<number> {
  return page.evaluate(async (ms) => {
    let frames = 0;
    const tick = () => {
      frames += 1;
      if (performance.now() - t0 < ms) requestAnimationFrame(tick);
    };
    const t0 = performance.now();
    requestAnimationFrame(tick);
    await new Promise((r) => setTimeout(r, ms + 50));
    return ms / Math.max(1, frames);
  }, span);
}

for (const island of ISLANDS) {
  test(`${island.name}: new island look`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await startVoyage(page);
    await dockIsland(page, island.id);
    await page.evaluate(() => window.__galewake?.grantInvulnerability(600_000));
    const layout = getIslandLayout(island.id as never);
    await page.waitForTimeout(900);
    await shot(page, `look-${island.id}-1-landing.png`);
    await placeAt(page, layout.npc.x + 200, layout.npc.y + 60);
    await shot(page, `look-${island.id}-2-town.png`);
    const hidden = layout.sigils.find((s) => s.source === "hidden") ?? layout.sigils[0]!;
    await placeAt(page, hidden.x + 60, hidden.y + 160);
    await shot(page, `look-${island.id}-3-wilds.png`);
    await placeAt(page, layout.garrison.x - 160, layout.garrison.y + layout.garrison.h / 2);
    await shot(page, `look-${island.id}-4-camp.png`);
    await placeAt(page, layout.bossGate.x, layout.bossGate.y + 120);
    await shot(page, `look-${island.id}-5-gate.png`);
    const ms = await frameMs(page);
    console.log(`LOOK ${island.id}: ${ms.toFixed(1)} ms per frame`);
    expect(errors).toEqual([]);
  });
}
