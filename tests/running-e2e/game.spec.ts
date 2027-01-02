import { expect, test, type Page } from "@playwright/test";
import type { Game } from "../../src/running/game.ts";

declare global {
  interface Window { __running: Game }
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  // Most tests have played before; the practice night is tested on its own with ?fresh.
  await page.addInitScript(() => {
    if (!location.search.includes("fresh")) localStorage.setItem("running-dark.seen", "1");
    if (!location.search.includes("fresh")) localStorage.setItem("running-dark.lessons", '["all"]');
  });
  await page.goto("/running-dark.html");
  await page.waitForSelector("html[data-ready]");
});
test.afterEach(() => expect(errors).toEqual([]));

/** Runs the night on with a careful crew on the signal, until something needs the player. */
const sailOn = (page: Page, seconds = 90): Promise<string> =>
  page.evaluate((limit) => {
    const game = window.__running;
    for (let i = 0; i < limit * 10; i += 1) {
      if (game.mode !== "sea") return game.mode;
      if (game.trip.caught > 0) {
        game.frame(0.1);
        continue;
      }
      if (game.paused) return "boarded";
      if (game.trip.slow) return "orders";
      const { v } = game.trip;
      const next = v.route[Math.min(v.leg + 1, v.route.length - 1)]!;
      const laneAt = v.sea.lane(next.x);
      const lane = (Math.abs(next.y - laneAt) < 92 || next.x < 330 || next.x > 2270) && next.stop === undefined;
      if (!v.ghost && v.signal !== lane) game.toggleSignal();
      game.frame(0.1);
    }
    return "time";
  }, seconds);

async function toChart(page: Page, cargo = "crude", ease = "calm"): Promise<void> {
  await page.locator("#play").click();
  await page.locator(`#${ease}`).click();
  await page.locator(`#cargo-${cargo}`).click();
  await expect(page.locator("#plan")).toBeVisible();
}
/** Picks the first order that isn't marked as trouble, as a player would. */
async function answer(page: Page): Promise<void> {
  const good = page.locator("#orders .list button:not(.bad):not(#order-board)");
  await ((await good.count()) ? good.first() : page.locator("#order-board")).click();
  await page.locator("#give").click();
}
/** Presses Hint and waits for the mate to finish thinking. */
async function askHint(page: Page): Promise<void> {
  await page.locator("#hint").click();
  // Let it think without waiting for the screen
  await page.evaluate(() => {
    while (window.__running.chart.thinking) window.__running.chart.draw(0);
  });
}
/** Sails, asking the mate for a way round if the line still runs onto rocks. */
async function setSail(page: Page): Promise<void> {
  for (let i = 0; i < 6 && !(await page.locator("#sail").isEnabled()); i += 1) await askHint(page);
  await page.locator("#sail").click();
}
async function cleanPlan(page: Page): Promise<void> {
  for (let i = 0; i < 25 && !(await page.evaluate(() => window.__running.chart.clean)); i += 1) await askHint(page);
  await expect(page.locator("#plan h2")).toHaveText(/clean/i);
}

test("plan a clean route, sail it, dock, and carry on after a reload", async ({ page }) => {
  await expect(page.locator("h1")).toHaveText("Running Dark");
  await toChart(page);
  await expect(page.locator("#plan h2")).not.toHaveText("A clean plan");
  await cleanPlan(page);
  await setSail(page);
  await expect(page.locator("#sig")).toContainText("Signal on");
  expect(await sailOn(page)).toBe("port");
  await expect(page.locator(".card h2")).toHaveText("Docked at Belmar");
  await expect(page.locator(".sum")).toContainText("$48,300");
  await page.locator("#next").click();
  await expect(page.locator(".card h2")).toHaveText("A woman with headphones round her neck");
  await page.locator("#choice-0").click();
  await expect(page.locator(".news")).toContainText("Ines joins the crew. Your ghosts last four seconds longer.");
  await page.locator("#next").click();
  await expect(page.locator(".card h2")).toHaveText("The shipyard");
  await expect(page.locator(".card")).toContainText("Ines (radio), content");
  await expect(page.locator(".card")).toContainText("Port Sel doesn’t know you.");
  await page.locator("#diary").click();
  await expect(page.locator(".news")).toHaveText("Fuel prices steady despite blockade. Inspectors call it “a mystery”.");
  await page.locator("#back").click();
  await page.locator("#yard-engine").click();
  await expect(page.locator("#strip-engine")).toBeVisible();
  await page.reload();
  await page.locator("#cont").click();
  await expect(page.locator("#strip-engine")).toBeVisible();
  await page.locator("#strip-engine").click();
  await expect(page.locator("#yard-engine")).toBeVisible();
  await page.locator("#next").click();
  await expect(page.locator(".card")).toContainText("night 2 of 8");
});

test("pulling the line makes a bend, tapping it takes it out, and the slider moves everyone", async ({ page }) => {
  await toChart(page);
  expect(await page.evaluate(() => window.__running.chart.dots().length)).toBe(0);
  const dot = (await page.evaluate(() => window.__running.chart.handles()))[1]!;
  const chips = await page.locator("#chips").textContent();
  await page.mouse.move(dot.x, dot.y);
  await page.mouse.down();
  await page.mouse.move(dot.x - 20, dot.y + 90, { steps: 4 });
  await page.mouse.up();
  expect(await page.locator("#chips").textContent()).not.toBe(chips);
  const bend = await page.evaluate(() => window.__running.chart.dots());
  expect(bend.length).toBe(1);
  await page.mouse.click(bend[0]!.x, bend[0]!.y);
  expect(await page.evaluate(() => window.__running.chart.dots().length)).toBe(0);
  // Undo brings it back, then takes it away again, as far as the bare line
  await page.locator("#undo").click();
  expect(await page.evaluate(() => window.__running.chart.dots())).toEqual(bend);
  await page.locator("#undo").click();
  await expect(page.locator("#undo")).toBeDisabled();
  expect(await page.locator("#chips").textContent()).toBe(chips);
  await page.locator("#go").click();
  const t = Number(await page.locator("#when").inputValue());
  await page.waitForTimeout(500);
  expect(Number(await page.locator("#when").inputValue())).toBeGreaterThan(t + 1);
});

test("real time at sea: the ship moves, the signal works, and the radar notices", async ({ page }) => {
  await toChart(page);
  await setSail(page);
  const ticks = (): Promise<number> => page.evaluate(() => window.__running.trip.v.ticks);
  const a = await ticks();
  await page.waitForTimeout(1500);
  const b = await ticks();
  expect(b - a).toBeGreaterThan(11);
  expect(b - a).toBeLessThan(21);
  await page.locator("#sig").click();
  await expect(page.locator("#sig")).toContainText("Signal off");
  await expect(page.locator("#say")).toContainText("Port radar sees a ship with no signal");
});

test("being spotted slows time, shows where each order leads, and obeys", async ({ page }) => {
  await toChart(page);
  await page.evaluate(() => {
    window.__running.c.night = 2;
    window.__running.plan("crude");
  });
  await setSail(page);
  expect(await sailOn(page)).toBe("orders");
  await expect(page.locator("#orders h2")).toContainText("has seen you. Orders, captain?");
  const before = await page.evaluate(() => window.__running.trip.v.ticks);
  await page.waitForTimeout(600);
  expect((await page.evaluate(() => window.__running.trip.v.ticks)) - before).toBeLessThanOrEqual(1);
  expect(await page.locator("#orders .list button").count()).toBeGreaterThanOrEqual(4);
  await page.locator("#order-hold").click();
  await expect(page.locator("#give")).toHaveText("Hold course");
  await page.locator("#redraw").click();
  await expect(page.locator("#plan")).toBeVisible();
  await expect(page.locator("#stand")).toHaveCount(0);
  await setSail(page);
  await expect(page.locator("#orders")).toBeHidden();
  await expect(page.locator("#acts")).toBeVisible();
});

test("a boarding can be talked through, and paid for", async ({ page }) => {
  await toChart(page);
  await page.evaluate(() => {
    window.__running.c.night = 2;
    window.__running.plan("crude");
  });
  await setSail(page);
  await sailOn(page);
  await page.locator("#order-board").click();
  await page.locator("#give").click();
  await expect(page.locator(".card h2")).toContainText("Explain.");
  await page.locator("#say-pay").click();
  await expect(page.locator(".card h2")).toHaveText("They let you go");
  await page.locator("#next").click();
  await expect(page.locator("#sheet")).toBeHidden();
  expect(await page.evaluate(() => window.__running.trip.pay)).toBeLessThan(42_000);
});

test("everything stays on the screen at each step", async ({ page }) => {
  const fits = async (ids: readonly string[]): Promise<void> => {
    const size = page.viewportSize()!;
    for (const id of ids) {
      const box = (await page.locator(id).boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, id).toBeLessThanOrEqual(size.width + 1);
      expect(box.y, id).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, id).toBeLessThanOrEqual(size.height + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  };
  await toChart(page);
  await page.evaluate(() => {
    window.__running.startAt("ring", 7);
    window.__running.c.fleets = 2;
    window.__running.plan("crates");
  });
  await page.locator("#sail").scrollIntoViewIfNeeded();
  await fits(["#sail", "#hint", "#zoomIn", "#zoomOut", "#fit", "#undo"]);
  await setSail(page);
  await fits(["#sig", "#ghost", "#ask", "#pause", "#mute", "#fast", "#info"]);
  await page.waitForTimeout(700);
  await page.locator("#ask").click();
  await fits(["#give", "#redraw", "#orders h2"]);
});

/** Plays one night from the cargo page to the morning report, the way a decent player would. */
async function playNight(page: Page, pick: number): Promise<void> {
  for (let go = 0; go < 8; go += 1) {
    // Losing the ship has its own test; here the night is tried until it works
    await page.evaluate(() => Object.assign(window.__running.c, { strikes: 0, file: 0 }));
    await oneTry(page, pick);
    if ((await page.locator(".card h2").first().textContent()) !== "Caught") return;
    // Caught: the same night again
    await page.locator("#next").click();
  }
  throw new Error("caught eight times on one night");
}
async function oneTry(page: Page, pick: number): Promise<void> {
  await expect(page.locator(".intro")).not.toBeEmpty();
  await page.locator('[id^="cargo-"]').nth(pick).click();
  for (let i = 0; i < 12 && (await page.locator("#hint").isEnabled()); i += 1) await askHint(page);
  await setSail(page);
  // Surprises need a redraw, and have their own test
  await page.evaluate(() => (window.__running.trip.v.surprises = []));
  const seen: string[] = [];
  for (let turn = 0; turn < 60; turn += 1) {
    const what = await sailOn(page);
    seen.push(`${what} ${await page.evaluate(() => `${(window.__running.trip.v.ticks / 10).toFixed(1)}s ${window.__running.trip.v.leg}/${window.__running.trip.v.route.length} ${document.querySelector("#orders:not([hidden]) .list")?.textContent ?? document.querySelector("#sheet:not([hidden]) h2")?.textContent ?? ""}`.slice(0, 160))}`);
    if (what === "port") return;
    expect(what).not.toBe("time");
    if (what === "orders") await answer(page);
    if (what === "boarded") await page.locator("#mend, #help, #say-pay:enabled, #say-radio").last().click();
    if (what === "boarded" && (await page.locator("#next").isVisible())) await page.locator("#next").click();
  }
  throw new Error(`the night never ended: ${seen.slice(-14).join(" | ")}`);
}

for (const [sea, name] of [["strait", "The Strait"], ["shallows", "The Shallows"], ["ice", "The Ice"], ["ring", "The Ring"]] as const) {
  test(`${name}: eight nights, from the first cargo to the bank`, async ({ page }, info) => {
    test.setTimeout(170_000);
    await expect(page.locator("#jump")).toHaveCount(0);
    await page.evaluate((at) => {
      window.__running.startAt(at, 0);
      window.__running.c.ease = "calm";
    }, sea);
    for (let night = 0; night < 8; night += 1) {
      await expect(page.locator(".card")).toContainText(`${name}, night ${night + 1} of 8`);
      await playNight(page, night % 3);
      await expect(page.locator(".card h2")).toHaveText(/Docked at|They kept the cargo/);
      await page.locator("#next").click();
      if (night === 7) break;
      while (await page.locator("#choice-0").isVisible()) {
        await page.locator("#choice-0").click();
        await page.locator("#next").click();
      }
      await expect(page.locator(".card h2")).toHaveText("The shipyard");
      await page.locator("#next").click();
    }
    const end = (await page.locator(".card h1, .card h2").first().textContent())!;
    expect(end).toMatch(sea === "ring" ? /paid for|bank takes/ : sea === "strait" ? /Out of the Strait/ : sea === "shallows" ? /last buoy/ : /Turning south/);
    console.log(info.project.name, name, end, JSON.stringify(await page.evaluate(() => window.__running.c.log.map((r) => [r.paid, r.photos, r.seized ? "seized" : ""].join(" ")))));
  });
}

test("the last choice leads to an ending that is remembered", async ({ page }) => {
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("ring", 7);
    Object.assign(g.c, { money: 900_000, sel: 12, navy: 6, broker: 5 });
  });
  await playNight(page, 1);
  await page.locator("#next").click();
  await expect(page.locator('[id^="end-"]')).toHaveCount(4);
  await page.locator("#end-convoy").click();
  await expect(page.locator("h1")).toHaveText("Every light in the harbour");
  await expect(page.locator(".card")).toContainText("1 of 6 endings seen");
  await page.locator("#next").click();
  await expect(page.locator("#play")).toBeVisible();
});

test("losing the ship lets you try the sea again, as it began", async ({ page }) => {
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("ring", 0);
    Object.assign(g.c, { night: 8, money: 5 });
    (g as unknown as { payBank(): void }).payBank();
  });
  await expect(page.locator("h1")).toHaveText("The bank takes the ship");
  await page.locator("#again").click();
  expect(await page.evaluate(() => [window.__running.c.sea, window.__running.c.night, window.__running.c.money])).toEqual(["ring", 0, 110_000]);
});

test("closing the game on the last morning of a sea still leads to the bank", async ({ page }) => {
  await page.evaluate(() => window.__running.startAt("strait", 7));
  await page.evaluate(() => Object.assign(window.__running.c, { money: 400_000, ease: "calm" }));
  await playNight(page, 1);
  await page.reload();
  await expect(page.locator("#cont")).toHaveText("Continue, The Strait, the bank");
  await page.locator("#cont").click();
  await expect(page.locator(".card h2")).toHaveText("Out of the Strait");
  await page.reload();
  await expect(page.locator("#cont")).toHaveText("Continue, The Shallows, night 1");
});

test("fast forward runs the night quicker, and stops when there is trouble", async ({ page }) => {
  await page.evaluate(() => {
    window.__running.startAt("strait", 0);
    window.__running.plan("crude");
    window.__running.trip.v.surprises = [{ at: 3, kind: "engine" }];
  });
  await setSail(page);
  await page.locator("#fast").click();
  await expect(page.locator("#fast")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".card h2")).toContainText("losing oil", { timeout: 2500 });
  await expect(page.locator("#fast")).toHaveAttribute("aria-pressed", "false");
});

test("big sums fit their boxes, even on a narrow phone", async ({ page }) => {
  if (page.viewportSize()!.width < 500) await page.setViewportSize({ width: 340, height: 700 });
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("ring", 4);
    g.c.money = 888_888;
    g.plan("crates");
    (g as unknown as { morning(seized: boolean): void }).morning(false);
  });
  const spill = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".sum div")].map((d) => d.scrollWidth - d.clientWidth));
  expect(Math.max(...spill)).toBeLessThanOrEqual(0);
});

test("surprises stop the night and ask", async ({ page }) => {
  await page.evaluate(() => window.__running.startAt("strait", 0));
  await page.evaluate(() => {
    const g = window.__running;
    g.plan("crude");
    g.trip.v.surprises = [{ at: 1, kind: "engine" }, { at: 2, kind: "distress" }, { at: 3, kind: "wind" }, { at: 4, kind: "stray" }];
  });
  await setSail(page);
  await sailOn(page);
  await expect(page.locator(".card h2")).toContainText("losing oil");
  await page.locator("#limp").click();
  await sailOn(page);
  await expect(page.locator(".card h2")).toContainText("taking on water");
  await page.locator("#help").click();
  const patrols = await page.evaluate(() => window.__running.trip.v.patrols.length);
  await sailOn(page, 4);
  expect(await page.evaluate(() => window.__running.trip.v.patrols.length)).toBe(patrols + 1);
  for (let turn = 0; turn < 40 && !(await page.evaluate(() => window.__running.trip.helped)); turn += 1) {
    if ((await sailOn(page, 2)) === "orders") await page.locator("#order-hold").click().then(() => page.locator("#give").click());
  }
  expect(await page.evaluate(() => [window.__running.trip.helped, window.__running.trip.rescue])).toEqual([true, null]);
});

test("the daily run is one try, and can be shared", async ({ page }) => {
  await page.locator("#daily").click();
  await page.locator("#start").click();
  for (let i = 0; i < 6 && (await page.locator("#hint").isEnabled()); i += 1) await askHint(page);
  await setSail(page);
  for (let turn = 0; turn < 60 && (await page.locator("#share").count()) === 0; turn += 1) {
    await sailOn(page);
    if (await page.locator("#orders").isVisible()) await answer(page);
    for (const id of ["#mend", "#help", "#say-pay", "#next"]) if (await page.locator(id).isVisible()) await page.locator(id).click();
  }
  await expect(page.locator("#share")).toContainText("Running Dark, ");
  await page.locator("#back").click();
  await page.locator("#daily").click();
  await expect(page.locator(".card")).toContainText("You’ve sailed tonight’s.");
  await expect(page.locator("#start")).toHaveCount(0);
});

test("endless nights move to another sea, and end when the cargo is seized", async ({ page }) => {
  await page.locator("#endless").click();
  await page.locator("#start").click();
  const first = await page.evaluate(() => window.__running.c.sea);
  await page.evaluate(() => (window.__running.c.ease = "calm"));
  await playNight(page, 0);
  await page.locator("#next").click();
  await page.locator("#next").click();
  expect(await page.evaluate(() => window.__running.c.sea)).not.toBe(first);
  await page.locator('[id^="cargo-"]').nth(0).click();
  await page.evaluate(() => (window.__running as unknown as { morning(seized: boolean): void }).morning(true));
  await page.locator("#next").click();
  await expect(page.locator("h1")).toHaveText("1 night");
  await expect(page.locator(".card")).toContainText("Your longest run so far");
});

/** Opens the game as somebody who has never played. */
async function newPlayer(page: Page): Promise<void> {
  await page.evaluate(() => localStorage.clear());
  await page.goto("/running-dark.html?fresh");
  await page.waitForSelector("html[data-ready]");
}

test("a first visit offers the tutorial, and it leads into the story", async ({ page }) => {
  test.setTimeout(120_000);
  await newPlayer(page);
  await expect(page.locator("#howto")).toContainText("Learn how to play");
  await expect(page.locator("#play, #daily, #endless")).toHaveCount(0);
  await page.locator("#howto").click();
  const bubble = page.locator("#bubble");
  for (const title of ["This is your chart", "Satellites take photos", "Two places to hide"]) {
    await expect(bubble).toContainText(title);
    await page.locator("#bubbleGo").click();
  }
  // Nothing but the thing being taught can be pressed
  await expect(bubble).toContainText("Bend the line");
  expect(await page.evaluate(() => {
    const box = document.getElementById("hint")!.getBoundingClientRect();
    return document.elementFromPoint(box.x + 5, box.y + 5)?.id;
  })).toBe("veil");
  const way = await page.evaluate(() => {
    const c = window.__running.chart;
    const area = c.goalArea()!;
    const from = c.handles()[0]!;
    return { from, to: { x: from.x < area.x + area.width / 2 ? area.right - 34 : area.left + 34, y: area.bottom - 34 } };
  });
  await page.mouse.move(way.from.x, way.from.y);
  await page.mouse.down();
  await page.mouse.move(way.to.x, way.to.y, { steps: 6 });
  await page.mouse.up();
  await expect(bubble).toContainText("Ask the mate");
  await page.locator("#hint").click();
  await expect(bubble).toContainText("All green", { timeout: 20_000 });
  await page.locator("#bubbleGo").click();
  await expect(page.locator("#go")).toHaveText("Preview");
  await page.locator("#go").click();
  await expect(page.locator("#plan")).toContainText("only a rehearsal");
  await expect(bubble).toContainText("Now do it for real", { timeout: 20_000 });
  await expect(page.locator("#sail")).toHaveText("Set sail");
  await page.locator("#sail").click();
  await expect(bubble).toContainText("The real night");
  await page.locator("#bubbleGo").click();
  const seen = new Set<string>();
  for (let i = 0; i < 30; i += 1) {
    await page.waitForFunction(() => {
      const g = window.__running;
      // Hurry the sailing along between lessons
      for (let k = 0; k < 20 && g.mode === "sea" && !g.pointer.open; k += 1) g.frame(0.1);
      return g.mode === "port" || g.pointer.open;
    });
    if (await page.evaluate(() => window.__running.mode === "port")) break;
    seen.add((await page.locator("#bubble b").textContent())!);
    if (await page.locator("#bubbleGo").isVisible()) await page.locator("#bubbleGo").click();
    else await page.locator("#sig").click();
  }
  expect([...seen].sort()).toEqual(["If things go wrong", "It missed you", "The buyer", "Turn your signal off", "Turn your signal on"]);
  await expect(page.locator(".card")).toContainText("saved on this device");
  expect(await page.evaluate(() => window.__running.trip.v.photos)).toBe(0);
  await page.locator("#next").click();
  await page.locator("#fair").click();
  await expect(page.locator(".card")).toContainText("The Strait, night 1 of 8");
  // From the second visit on, it's one option among the others
  await page.reload();
  await expect(page.locator("#howto b")).toHaveText("How to play");
  await expect(page.locator("#daily")).toBeVisible();
  await page.locator("#play").click();
  await expect(page.locator("#fair")).toBeVisible();
});

test("someone who knows the game can pass over the tutorial, and leaving it is safe", async ({ page }) => {
  await newPlayer(page);
  await page.locator("#howto").click();
  // Leaving halfway isn't learning it: the offer stays
  await page.evaluate(() => window.__running.title());
  await expect(page.locator("#howto")).toContainText("Learn how to play");
  await page.locator("#howto").click();
  await page.locator("#bubbleSkip").click();
  await expect(page.locator("#fair")).toBeVisible();
  await expect(page.locator("#veil")).toBeHidden();
  await newPlayer(page);
  await page.locator("#known").click();
  await expect(page.locator("#play")).toBeVisible();
  await page.locator("#howto").click();
  await expect(page.locator("#bubble")).toContainText("This is your chart");
  await page.evaluate(() => window.__running.title());
  await expect(page.locator("#bubble")).toBeHidden();
  await expect(page.locator("h1")).toHaveText("Running Dark");
});

test("the ghost and the orders are explained the first time, once", async ({ page }) => {
  await newPlayer(page);
  await page.evaluate(() => {
    window.__running.startAt("strait", 2);
    window.__running.plan("crude");
  });
  await setSail(page);
  await expect(page.locator("#bubble")).toContainText("New: cast a ghost");
  await expect(page.locator("#bubble")).toContainText("fake copy of your ship");
  const ticks = await page.evaluate(() => window.__running.trip.v.ticks);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__running.trip.v.ticks)).toBe(ticks);
  await page.locator("#bubbleGo").click();
  await page.evaluate(() => window.__running.openOrders(0));
  await expect(page.locator("#bubble")).toContainText("They’ve seen you");
  await page.locator("#bubbleGo").click();
  await page.evaluate(() => {
    window.__running.trip.slow = null;
    window.__running.openOrders(0);
  });
  await expect(page.locator("#bubble")).toBeHidden();
});

test("reset clears the line, undo brings it back, and the key explains the map", async ({ page }) => {
  await toChart(page);
  await expect(page.locator("#reset")).toBeDisabled();
  await askHint(page);
  const dots = await page.evaluate(() => window.__running.chart.dots().length);
  expect(dots).toBeGreaterThan(2);
  await page.locator("#reset").click();
  expect(await page.evaluate(() => window.__running.chart.dots().length)).toBe(0);
  await page.locator("#undo").click();
  expect(await page.evaluate(() => window.__running.chart.dots().length)).toBe(dots);
  await page.locator("#key").click();
  await expect(page.locator(".card")).toContainText("The dotted loop is the path it repeats all night");
  await page.locator("#next").click();
  await expect(page.locator("#plan")).toBeVisible();
});

test("sound can be turned off on every screen, and stays off", async ({ page }) => {
  await expect(page.locator("#mute")).toBeVisible();
  await page.locator("#mute").click();
  await expect(page.locator("#mute")).toHaveAttribute("aria-label", "Turn sound on");
  await page.reload();
  await expect(page.locator("#mute")).toHaveAttribute("aria-label", "Turn sound on");
  await page.locator("#play").click();
  await expect(page.locator("#mute")).toBeVisible();
  await page.locator("#calm").click();
  await page.locator("#cargo-crude").click();
  await page.locator("#mute").click();
  await expect(page.locator("#mute")).toHaveAttribute("aria-label", "Turn sound off");
});

test("signal on in closed water shows a warning until it is off", async ({ page }) => {
  await toChart(page);
  await setSail(page);
  await page.evaluate(() => {
    const g = window.__running;
    const v = g.trip.v;
    v.signal = true;
    v.route = [{ x: 1200, y: 200, a: 0, done: 0 }, { x: 1210, y: 200, a: 0, done: 0 }];
    v.leg = 0;
    g.frame(0.1);
  });
  await expect(page.locator("#warn")).toBeVisible();
  await expect(page.locator("#warn")).toContainText("SIGNAL ON IN CLOSED WATER");
  await page.locator("#sig").click();
  await expect(page.locator("#warn")).toBeHidden();
});

/** A satellite takes the photo that proves it. */
const secondPhoto = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const g = window.__running;
    g.trip.v.photos = 2;
    (g as unknown as { happened(e: unknown): void }).happened({ kind: "satellite", how: "open", at: { x: 0, y: 0 } });
  });

test("the second photo ends the night at once, and the night has to be sailed again", async ({ page }) => {
  await toChart(page, "crude", "fair");
  await expect(page.locator("#hint")).toContainText("2 left");
  await setSail(page);
  await secondPhoto(page);
  await expect(page.locator("#say")).toContainText("They know it’s you");
  await expect(page.locator(".card h2")).toHaveText("Caught", { timeout: 5000 });
  await expect(page.locator(".card")).toContainText("The first night is practice");
  await page.locator("#next").click();
  await expect(page.locator(".card")).toContainText("night 1 of 8");
  expect(await page.evaluate(() => [window.__running.c.strikes, window.__running.c.file])).toEqual([0, 0]);
});

test("three seizures in one sea and the Navy keeps the ship; the file follows you", async ({ page }) => {
  await page.evaluate(() => window.__running.startAt("strait", 2));
  for (let n = 1; n <= 3; n += 1) {
    await page.locator("#cargo-crude").click();
    await setSail(page);
    await secondPhoto(page);
    if (n === 3) break;
    await expect(page.locator(".card h2")).toHaveText("Caught", { timeout: 5000 });
    await expect(page.locator(".card")).toContainText(`Renn’s file on you: ${n} photo`);
    await page.locator("#next").click();
    await expect(page.locator(".card")).toContainText(`night 3 of 8`);
    await expect(page.locator(".card")).toContainText(`Seized ${n} of 3 times`);
  }
  await expect(page.locator("h1")).toHaveText("The Navy keeps the ship", { timeout: 5000 });
  await page.locator("#again").click();
  expect(await page.evaluate(() => [window.__running.c.night, window.__running.c.strikes])).toEqual([2, 0]);
});

test("waiting dark at the harbour says why, and never leaves you stuck", async ({ page }) => {
  await toChart(page);
  await setSail(page);
  await page.evaluate(() => {
    const { v } = window.__running.trip;
    Object.assign(v, { stopsDone: v.night.stops.length, signal: false, patrols: [], surprises: [] });
    v.leg = v.route.length - 1;
  });
  await expect(page.locator("#warn")).toHaveText("BELMAR IS WAITING. Turn your signal on.");
  const photos = await page.evaluate(() => {
    for (let i = 0; i < 40; i += 1) window.__running.frame(0.1);
    return window.__running.trip.v.photos;
  });
  expect(photos).toBe(0);
  await page.evaluate(() => {
    for (let i = 0; i < 30 && window.__running.mode === "sea"; i += 1) window.__running.frame(0.1);
  });
  await expect(page.locator(".card h2")).toHaveText("Docked at Belmar");
});

test("the buyer's reason for not coming stays on the screen", async ({ page }) => {
  await toChart(page);
  await setSail(page);
  await page.evaluate(() => {
    const { v } = window.__running.trip;
    Object.assign(v, { signal: true, patrols: [], surprises: [] });
    v.leg = v.route.findIndex((p) => p.stop === 0) + 2;
  });
  await expect(page.locator("#warn")).toHaveText("THE BUYER IS WAITING. Turn your signal off.");
  await page.locator("#sig").click();
  await expect(page.locator("#warn")).toBeHidden();
});

test("hints run out, and the chart says what a bad line will cost", async ({ page }) => {
  await toChart(page, "crude", "fair");
  await expect(page.locator("#verdict")).not.toBeEmpty();
  await askHint(page);
  await expect(page.locator("#hint")).toContainText("1 left");
  // An idea that leads nowhere isn't charged, so ask until the second one is spent
  for (let i = 0; i < 20 && (await page.locator("#hint").isEnabled()); i += 1) await askHint(page);
  await expect(page.locator("#hint")).toBeDisabled();
});

test("the map zooms with two fingers and moves with one, without touching the line", async ({ page, hasTouch }) => {
  test.skip(!hasTouch, "needs a touch screen");
  await toChart(page);
  const look = (): Promise<{ zoom: number; at: { x: number; y: number } }> => page.evaluate(() => window.__running.chart.looking);
  const dots = (): Promise<number> => page.evaluate(() => window.__running.chart.dots().length);
  const map = (await page.locator("#zoom").boundingBox())!;
  const [x, y] = [150, Math.round(map.y / 2)];
  await expect(page.locator("#zoomTip")).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: number[][]): Promise<unknown> => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([px, py], id) => ({ x: px!, y: py!, id })) });
  await touch("touchStart", [[x - 20, y], [x + 20, y]]);
  for (let i = 1; i <= 5; i += 1) await touch("touchMove", [[x - 20 - i * 10, y], [x + 20 + i * 10, y]]);
  await touch("touchEnd", []);
  const near = await look();
  expect(near.zoom).toBeGreaterThan(2.5);
  expect(await dots()).toBe(0);
  await expect(page.locator("#zoomTip")).toBeHidden();
  // Drag from a spot with no line under it
  const clear = await page.evaluate(() => {
    const c = window.__running.chart as unknown as { frame(): { k: number; x: number; y: number; w: number; h: number }; route: Array<{ x: number; y: number }> };
    const f = c.frame();
    for (let py = 60; py < f.h - 60; py += 20) for (let px = 40; px < f.w - 40; px += 20) if (c.route.every((s) => Math.hypot(f.x + s.x * f.k - px, f.y + s.y * f.k - py) > 60)) return [px, py];
    return null;
  });
  expect(clear).not.toBeNull();
  await touch("touchStart", [clear!]);
  for (let i = 1; i <= 4; i += 1) await touch("touchMove", [[clear![0]! + i * 8, clear![1]! + i * 4]]);
  await touch("touchEnd", []);
  expect((await look()).at).not.toEqual(near.at);
  expect(await dots()).toBe(0);
  await page.waitForTimeout(400);
  await page.locator("#fit").click();
  expect((await look()).zoom).toBe(1);
});

test("zoom buttons go to the trouble, a bend lands where the finger is, and the panel can shrink", async ({ page }) => {
  await toChart(page);
  await page.locator("#zoomIn").click();
  expect((await page.evaluate(() => window.__running.chart.looking)).zoom).toBe(2);
  await expect(page.locator("#zoomOut")).toBeEnabled();
  const size = page.viewportSize()!;
  const grip = (await page.evaluate(() => window.__running.chart.handles())).find((h) => h.x > 30 && h.x < size.width - 340 * Number(size.width > 700) - 30 && h.y > 60 && h.y < size.height * (size.width > 700 ? 0.7 : 0.35));
  expect(grip).toBeDefined();
  await page.mouse.move(grip!.x, grip!.y);
  await page.mouse.down();
  await page.mouse.move(grip!.x + 12, grip!.y + 30, { steps: 3 });
  const dot = (await page.evaluate(() => window.__running.chart.dots()))[0]!;
  await page.mouse.up();
  expect(Math.hypot(dot.x - grip!.x - 12, dot.y - grip!.y - 30)).toBeLessThan(2);
  if (size.width < 700) {
    const tall = (await page.locator("#plan").boundingBox())!.height;
    await page.locator("#big").click();
    expect((await page.locator("#plan").boundingBox())!.height).toBeLessThan(tall - 40);
    await expect(page.locator("#sail")).toBeVisible();
  }
});

test("dawn ends a night that has gone on too long", async ({ page }) => {
  await toChart(page);
  await setSail(page);
  await page.evaluate(() => {
    const { v } = window.__running.trip;
    Object.assign(v, { ticks: 1505, signal: false, patrols: [], surprises: [] });
    window.__running.frame(0.1);
  });
  await expect(page.locator("#warn")).toContainText("IT’S GETTING LIGHT");
  await page.evaluate(() => {
    window.__running.trip.v.ticks = 1805;
    window.__running.frame(0.1);
  });
  await expect(page.locator(".card h2")).toHaveText("Caught", { timeout: 5000 });
  await expect(page.locator(".card")).toContainText("The sun came up");
});

test("a delay that breaks the plan says so, and how to fix it", async ({ page }) => {
  await toChart(page);
  await cleanPlan(page);
  await setSail(page);
  await page.evaluate(() => Object.assign(window.__running.trip.v, { patrols: [], surprises: [{ at: 3, kind: "engine" }] }));
  await sailOn(page);
  await page.locator("#mend").click();
  await expect(page.locator("#say")).toContainText("You’re late for your satellites. Tap Orders and redraw the line.");
  await page.locator("#ask").click();
  await page.locator("#redraw").click();
  await expect(page.locator("#chips .bad").first()).toBeVisible();
});

test("large amounts fit their boxes in the morning report, even on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => {
    const g = window.__running;
    g.startAt("ring", 2);
    g.c.money = 968_888;
    g.plan("crude");
    (g as unknown as { morning(seized: boolean): void }).morning(false);
  });
  const over = await page.evaluate(() =>
    [...document.querySelectorAll(".sum b")].filter((b) => {
      const text = document.createRange();
      text.selectNodeContents(b);
      return text.getBoundingClientRect().right > b.parentElement!.getBoundingClientRect().right - 2;
    }).map((b) => b.textContent));
  expect(over).toEqual([]);
});
