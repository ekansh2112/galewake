// The sea screen, on its own, for the owner's approval. It sails real nights with the real
// rules; the chart, orders and port screens come next.
import Phaser from "phaser";
import { STRAIT } from "./core/nights.ts";
import { solve } from "./core/orders.ts";
import { TICK, seeded } from "./core/sea.ts";
import { carefulSignal, castGhost, firstLine, routeOf, setRoute, startVoyage, tick, type Voyage } from "./core/voyage.ts";
import { Hud } from "./view/hud.ts";
import { SeaScene, type Look } from "./view/SeaScene.ts";

/** What the preview can show: a night, how it looks, and whether the route is a good one. */
const LOOKS: ReadonlyArray<{ name: string; night: number; look: Look; clean: boolean }> = [
  { name: "A quiet run", night: 0, look: { rain: false, moon: 1 }, clean: true },
  { name: "Spotted", night: 2, look: { rain: false, moon: 1 }, clean: false },
  { name: "Full moon", night: 5, look: { rain: false, moon: 1.7 }, clean: true },
  { name: "Storm", night: 6, look: { rain: true, moon: 0.15 }, clean: true },
];

const scene = new SeaScene();
const root = document.getElementById("sea")!;
let v: Voyage;
let current = 0;
/** The crew works the signal until you touch it. */
let crew = true;
let over = 0;
let bank = 0;
let hud: Hud;

/** Big pixels: two or more screen pixels for each one drawn. */
function size(): { w: number; h: number; scale: number } {
  const scale = Math.max(2, Math.round(Math.min(innerWidth / 195, innerHeight / 260)));
  return { w: Math.ceil(innerWidth / scale) + 2, h: Math.ceil(innerHeight / scale) + 2, scale };
}

function begin(i: number): void {
  current = i;
  const { night, look, clean } = LOOKS[i]!;
  v = startVoyage({ night: STRAIT[night]!, learned: { ghost: false, cloud: false, exitX: null }, fit: { speed: 1, loud: 1 }, extraPatrols: 0, fleets: night === 5 ? 2 : 0 });
  let marks = firstLine(v);
  for (let seed = 1; clean && seed < 5; seed += 1) {
    const found = solve(v, marks, seeded(seed), 900);
    if (found) {
      marks = found.marks;
      break;
    }
  }
  setRoute(v, routeOf(v, marks));
  crew = true;
  over = 0;
  bank = 0;
  scene.show(v, look);
  hud.say("The ship follows your line. Tap the signal to take over from the crew.", 5);
  document.querySelectorAll("#looks button").forEach((b, n) => b.classList.toggle("on", n === i));
}

function sail(): void {
  if (crew) v.signal = carefulSignal(v);
  scene.beforeTick();
  for (const e of tick(v)) {
    if (e.kind === "satellite") {
      if (e.how === "open") scene.photo();
      if (e.how !== "lane") hud.say({ open: "Photographed from orbit. A patrol is coming to look.", cloud: "Nothing but cloud. They missed you.", fleet: "One more boat among the fishing fleet.", ghost: "They’re watching your ghost." }[e.how]);
    } else if (e.kind === "seen") hud.say(v.patrols[e.patrol]!.renn ? "It’s Renn. She’s seen you." : "A patrol has seen you.");
    else if (e.kind === "lost") hud.say("You’ve lost them.");
    else if (e.kind === "loaded") hud.say("Paid. Back to the lane.");
    else if (e.kind === "radar") hud.say("Port radar sees a ship with no signal.");
    else if (e.kind === "board") {
      hud.say("They’re coming aboard.", 9);
      over = 4;
      return;
    } else if (e.kind === "arrived") {
      hud.say("Docked at Belmar.", 9);
      over = 4;
      return;
    }
  }
}

const first = size();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: root,
  width: first.w,
  height: first.h,
  backgroundColor: "#04171f",
  pixelArt: true,
  roundPixels: true,
  banner: false,
  fps: { panicMax: 0, min: 2 },
  scale: { mode: Phaser.Scale.NONE },
  audio: { noAudio: true },
  scene: [],
});
function fit(): void {
  const s = size();
  game.scale.resize(s.w, s.h);
  game.canvas.dataset["scale"] = String(s.scale);
  game.canvas.style.width = `${s.w * s.scale}px`;
  game.canvas.style.height = `${s.h * s.scale}px`;
}

game.events.once("ready", () => {
  game.scene.add("running-sea", scene, true);
  scene.events.once("ready", () => {
    hud = new Hud({
      signal: () => {
        crew = false;
        if (!v.ghost) v.signal = !v.signal;
      },
      ghost: () => castGhost(v),
    });
    document.getElementById("looks")!.append(...LOOKS.map((l, i) => {
      const b = document.createElement("button");
      b.textContent = l.name;
      b.id = `look-${i}`;
      b.onclick = () => begin(i);
      return b;
    }));
    fit();
    begin(0);
    addEventListener("resize", () => {
      fit();
      scene.show(v, LOOKS[current]!.look);
    });
    scene.events.on("update", (_: number, ms: number) => {
      const seconds = Math.min(0.1, ms / 1000);
      if (over > 0) {
        over -= seconds;
        if (over <= 0) begin(current);
      } else {
        bank += seconds;
        while (bank >= TICK && over <= 0) {
          bank -= TICK;
          sail();
        }
      }
      scene.draw(Math.min(1, bank / TICK), seconds, false);
      hud.update(v, scene, seconds);
    });
    document.documentElement.dataset["ready"] = "1";
  });
});

// For the UI tests.
Object.assign(window, { __running: { get voyage() { return v; }, get fps() { return game.loop.actualFps; }, skip(seconds: number) { for (let i = 0; i < seconds * 10 && over <= 0; i += 1) sail(); } } });
