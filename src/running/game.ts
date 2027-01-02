// The run of the game: port, chart, sea, morning. Rules are in core/, pictures in view/.
import {
  CARGO, CREW, FILE, SLOTS, YARD, bribeShare, buy, canBuy, changes, dueOf, finishNight, hintsFor, known, newCampaign, nextSea, nightNumber, nightOf, offers, payFor, photoLimit, sail as prepare, seaDone, settle, sides, stock, strikeLimit, strip,
  type Campaign, type CargoId, type CrewId, type Ease, type FittingId, type Standing,
} from "./core/campaign.ts";
import { dailyRun, endlessNext, endlessStart, shareText } from "./core/modes.ts";
import { STRAIT } from "./core/nights.ts";
import { detour, ordersFor, redrawn, type Order, type OrderId } from "./core/orders.ts";
import { TICK, clamp, dist, inLane } from "./core/sea.ts";
import { BROKER, CROSSING, ENDINGS, GOODBYE, NEW, endingsOpen, newsFor, rennLog, sceneFor, type EndingId } from "./core/story.ts";
import { ORDER, SEAS } from "./core/seas.ts";
import type { Pt, SeaId } from "./core/sea.ts";
import { DAWN, GHOST, bandX, castGhost, cloudX, firstLine, forecast, letGo, limp, mend, now, setRoute, shipAt, startVoyage, stray, tick, windUp, type SeaEvent, type SurpriseKind, type Voyage } from "./core/voyage.ts";
import { Chart, type ChartOptions, STANDING, clockOf } from "./view/chart.ts";
import { practice } from "./practice.ts";
import { Pointer, type Step } from "./view/pointer.ts";
import { SeaView } from "./view/seaView.ts";
import { sound } from "./view/sound.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const money = (v: number): string => `$${Math.round(v).toLocaleString("en-US")}`;
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const SAVE = "running-dark.run";
/** Set once the practice night has been played or passed over. */
const SEEN = "running-dark.seen";
/** Things explained once, when they first turned up. */
const LESSONS = "running-dark.lessons";
/** Set once the map has been zoomed, so the tip about it goes. */
const ZOOMED = "running-dark.zoomed";
/** How things stood when this sea began, to try it again after losing. */
const SEA = "running-dark.sea";
/** What outlives a run: endings seen, and the best of the other two modes. */
const SHELF = "running-dark.shelf";
interface Shelf { endings: EndingId[]; daily: Record<string, number>; endless: number }
/** Google Play wants the policy linked inside the app. In the app it opens in the phone's browser. */
const PRIVACY = `<p class="saved" style="text-align:center"><a href="https://runningdark.projectbase.tech/privacy.html" target="_blank" rel="noopener" style="color:inherit;display:inline-block;padding:12px">Privacy policy</a></p>`;
type Run = "practice" | "story" | "daily" | "endless";
const store = {
  get<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Private window: play on without saving.
    }
  },
};

/** What the night remembers beyond the rules of the sea. */
interface Trip {
  v: Voyage;
  cargo: CargoId;
  pay: number;
  used: { radio: boolean; weather: boolean };
  /** A hidden tank works once a night, and so does a kind sailor. */
  tank: boolean;
  lune: boolean;
  mercy: boolean;
  darkFor: number;
  cloudsUsed: number;
  ghostsUsed: number;
  /** Turn the signal on by itself on reaching the lane. */
  autoOn: boolean;
  told: Set<string>;
  /** What you did about a distress call. */
  helped: boolean;
  passed: boolean;
  /** Where the sinking boat is, once you've said you're coming. */
  rescue: Pt | null;
  /** Seconds left of looking at the photo that ended the night, and seconds spent dark at the quay. */
  caught: number;
  waited: number;
  boardings: number;
  dawn: boolean;
  slow: { patrol: number | null; orders: Order[]; pick: OrderId | "board" | null } | null;
  hints: number;
  /** How things stood before the night, for the one practice night you may sail again. */
  before: Campaign | null;
}
const ORDERS: Record<OrderId, string> = { cloud: "Run for cloud", ghost: "Cast a ghost", lane: "Run for the lane", crowd: "Hide in the crowd", still: "Cut the engines", hold: "Hold course" };
const ICON = {
  on: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8q4 4 0 8M18.5 5.5q7 6.5 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6m0-6l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  fast: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
};

export class Game {
  mode: "title" | "port" | "chart" | "sea" | "over" = "title";
  paused = false;
  /** Time runs three times as fast while nothing needs you. */
  fast = false;
  c: Campaign = newCampaign();
  run: Run = "story";
  private nights = 0;
  private day = "";
  trip!: Trip;
  readonly view = new SeaView($<HTMLCanvasElement>("c"));
  readonly chart = new Chart(this.view);
  readonly pointer = new Pointer();
  private bank = 0;
  private sayFor = 0;
  private buttons = "";

  constructor() {
    const canvas = this.view.canvas;
    canvas.addEventListener("pointerdown", (e) => {
      if (this.mode === "chart") {
        canvas.setPointerCapture(e.pointerId);
        this.chart.grab(e);
      } else if (this.mode === "sea" && now(this.trip.v) > 0.5) this.openOrders(null);
    });
    canvas.addEventListener("pointermove", (e) => this.mode === "chart" && this.chart.drag(e));
    for (const end of ["pointerup", "pointercancel"] as const) addEventListener(end, (e) => this.chart.drop(e));
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (this.mode !== "chart") return;
        e.preventDefault();
        this.chart.wheel(e);
      },
      { passive: false },
    );
    addEventListener("resize", () => this.view.resize());
    addEventListener("keydown", (e) => {
      if (e.repeat || (e.target as HTMLElement).tagName === "INPUT") return;
      const key = e.key.toLowerCase();
      if (key === " " && this.mode === "sea") {
        e.preventDefault();
        this.toggleSignal();
      }
      if (key === "g") this.ghost();
      if (key === "o") this.openOrders(null);
      if (key === "p") this.pause();
      if (key === "f") this.setFast(!this.fast);
    });
    document.addEventListener("visibilitychange", () => document.hidden && this.pause());
    $("pause").innerHTML = ICON.pause;
    $("pause").setAttribute("aria-label", "Pause");
    $("pause").onclick = () => this.pause();
    $("key").onclick = () => this.mapKey();
    $("fast").innerHTML = ICON.fast;
    $("fast").setAttribute("aria-label", "Fast forward");
    $("fast").onclick = () => this.setFast(!this.fast);
    $("sig").onclick = () => this.toggleSignal();
    $("ghost").onclick = () => this.ghost();
    $("ask").onclick = () => this.openOrders(null);
    $("mute").onclick = () => {
      sound.on = !sound.on;
      sound.start();
      localStorage.setItem("running-dark.sound", sound.on ? "on" : "off");
      this.showSound();
    };
    this.showSound();
    this.title();
  }
  private setFast(on: boolean): void {
    this.fast = on;
    $("fast").setAttribute("aria-pressed", String(on));
  }
  /** While the signal is on outside the lane, say so until it's off. */
  /** Home, but dark: the harbour won't open until the signal is on. */
  private atDock(): boolean {
    const { v } = this.trip;
    return !v.signal && v.stopsDone === v.night.stops.length && v.leg >= v.route.length - 1;
  }
  private warning(): void {
    const { v } = this.trip;
    const me = shipAt(v);
    const text = this.atDock()
      ? `${v.sea.to.name.toUpperCase()} IS WAITING. Turn your signal on.`
      : v.signal && !v.ghost && me.stop === v.stopsDone
        ? "THE BUYER IS WAITING. Turn your signal off."
        : v.signal && !v.ghost && me.stop === undefined && !inLane(v.sea, me)
          ? "SIGNAL ON IN CLOSED WATER. Turn it off now."
          : "";
    const shown = text || (now(v) > DAWN.light ? "IT’S GETTING LIGHT. Be in before dawn." : "");
    const el = $("warn");
    el.hidden = !shown || this.trip.caught > 0;
    if (shown && el.textContent !== shown) el.textContent = shown;
    $("sig").classList.toggle("alarm", !!text);
  }
  private showSound(): void {
    $("mute").innerHTML = sound.on ? ICON.on : ICON.off;
    $("mute").setAttribute("aria-label", sound.on ? "Turn sound off" : "Turn sound on");
  }

  // ---------- Words on screen ----------
  private sheet(html: string, acts: Record<string, () => void>): void {
    const s = $("sheet");
    s.innerHTML = `<div class="card">${html}</div>`;
    s.hidden = false;
    s.scrollTop = 0;
    for (const [id, act] of Object.entries(acts)) {
      const b = document.getElementById(id);
      if (b) b.onclick = act;
    }
  }
  private look(name: "t" | "port" | "ch" | "sl" | ""): void {
    $("app").className = name;
  }
  private say(text: string, seconds = 3.5): void {
    $("say").textContent = text;
    $("say").hidden = !text;
    this.sayFor = seconds;
  }
  /** Something worth saying only once a night. */
  private tell(id: string, text: string, seconds: number): void {
    if (this.trip.told.has(id)) return;
    this.trip.told.add(id);
    this.say(text, seconds);
  }

  // ---------- Port ----------
  title(): void {
    this.stopLesson();
    this.mode = "title";
    this.run = "story";
    this.paused = false;
    sound.music("strait", "port");
    this.look("t");
    $("plan").hidden = true;
    $("orders").hidden = true;
    this.say("");
    // A quiet picture behind the title: the tanker slipping under cloud near its buyer.
    const night = STRAIT[0]!;
    const v = startVoyage({ night: { ...night, stops: [{ x: 1330, y: 250, name: "" }] }, learned: newCampaign().learned, fit: { speed: 1, loud: 1 }, extraPatrols: 0, fleets: 0 });
    const clouds = v.clouds.map((q, i) => (i === 0 ? { ...q, x0: 1040, y: 190 } : i === 1 ? { ...q, x0: 1450, y: 300 } : q));
    Object.assign(v, { clouds, signal: false });
    setRoute(v, [{ x: 1210, y: 330, a: 1.2, done: 0 }]);
    Object.assign(v.patrols[0]!, { x: 1480, y: 560, a: -0.9 });
    this.trip = this.newTrip(v, "crude", 0);
    this.view.reset(v);
    const saved = this.saved();
    if (!store.get<boolean>(SEEN) && !saved) return this.welcome();
    this.sheet(
      `<h1>Running Dark</h1><p>You owe the bank for an old tanker. There’s a blockade, and a city on the other side of it.</p>
      <p><b>Plan</b> your route around the satellites and patrols. <b>Watch</b> it play out. When you’re spotted, give the order.</p>
      ${saved ? `<button class="go" id="cont">Continue, ${SEAS[saved.sea].name}, ${seaDone(saved) ? "the bank" : `night ${saved.night + 1}`}</button>` : `<button class="go" id="play">Take the job<small style="display:block;font:400 14px Barlow,sans-serif">The story: 32 nights, saved as you go</small></button>`}
      <div class="two">${saved ? `<button class="alt" id="play"><b>New story</b><small>Start over from the first sea</small></button>` : ""}<button class="alt" id="daily"><b>Tonight’s run</b><small>One chart a day, the same for everyone. One try.</small></button><button class="alt" id="endless"><b>Endless nights</b><small>Random seas, until your cargo is seized</small></button><button class="alt" id="howto"><b>How to play</b><small>The tutorial, about two minutes</small></button></div>${PRIVACY}`,
      {
        play: () => this.ease(),
        howto: () => this.teach(() => this.title(), "Back to the title"),
        cont: () => {
          sound.start();
          this.run = "story";
          this.c = saved!;
          // Closed on the last morning of a sea: the bank is still waiting.
          if (seaDone(this.c)) this.payBank();
          else this.ashore();
        },
        daily: () => this.daily(),
        endless: () => this.endless(),
      },
    );
  }
  /** The first visit: nothing to choose from but learning the game. */
  private welcome(): void {
    this.sheet(
      `<h1>Running Dark</h1><p>You owe the bank for an old tanker. There’s a blockade, and a city on the other side of it.</p>
      <p><b>First time here?</b> The tutorial sails one short night with you and shows you everything you need.</p>
      <button class="go pulse" id="howto">Learn how to play<small style="display:block;font:400 14px Barlow,sans-serif">Tutorial, about two minutes</small></button>
      <button class="alt" id="known" style="text-align:center;justify-content:center;justify-items:center"><b>I already know how to play</b></button>${PRIVACY}`,
      {
        howto: () => this.teach(() => this.ease(), "Start the story"),
        known: () => {
          store.set(SEEN, true);
          this.title();
        },
      },
    );
  }
  private saved(): Campaign | null {
    const c = store.get<Campaign>(SAVE);
    return c?.version === 2 && (c.night > 0 || c.strikes > 0 || c.sea !== "strait") ? { ...newCampaign(), ...c } : null;
  }
  private get shelf(): Shelf {
    return { endings: [], daily: {}, endless: 0, ...store.get<Partial<Shelf>>(SHELF) };
  }
  private save(): void {
    if (this.run !== "story") return;
    store.set(SAVE, this.c);
    // Asks the browser not to clear the save when it runs short of room
    void navigator.storage?.persist?.().catch(() => undefined);
  }
  // ---------- Learning ----------
  /** Time stands still while something is being explained. */
  hold = false;
  private lesson = 0;
  private waiting: { ready(): boolean; go(): void } | null = null;
  /** Resolves once something is true. Looked at every frame. */
  until(ready: () => boolean): Promise<void> {
    return new Promise((go) => (this.waiting = { ready, go }));
  }
  private learn(): void {
    this.pointer.place();
    const { waiting } = this;
    if (!waiting?.ready()) return;
    this.waiting = null;
    // Stop the night at once: the lesson opens a moment later, and the ship mustn't sail on until then
    if (this.mode === "sea") this.hold = true;
    waiting.go();
  }
  private stopLesson(): void {
    this.lesson += 1;
    this.hold = false;
    this.waiting = null;
    this.chart.goal = null;
    this.pointer.hide();
  }
  /** Sets up the practice night. The answer says whether that lesson is still the one going on. */
  startPractice(): () => boolean {
    this.stopLesson();
    sound.start();
    this.run = "practice";
    this.c = newCampaign();
    this.plan("crude");
    const mine = this.lesson;
    return () => mine === this.lesson;
  }
  endPractice(done: () => void, label: string): void {
    store.set(SEEN, true);
    this.portLook();
    sound.chord([523, 659, 784, 1046]);
    this.sheet(
      `<h2>You know how to play</h2><p>Real nights add <b>patrols</b>, and Captain Renn, who remembers every photo of you. You start from a straight line and find your own way.</p>
      <p><b>Between nights</b> you’re in port. You’ll read what your cargo did, talk to people whose answers change the next night, and fix up the ship.</p>
      <p><b>Your progress is saved on this device</b> after every night, so you can close the game and come back tomorrow.</p><button class="go" id="next">${label}</button>`,
      { next: done },
    );
  }
  private teach(next: () => void, label: string): void {
    const go = (): void => {
      store.set(SEEN, true);
      this.stopLesson();
      next();
    };
    void practice(this, go, label);
  }
  /** Explains something the first time it turns up, and never again. */
  private first(id: string, step: Step): void {
    const known_ = store.get<string[]>(LESSONS) ?? [];
    if (known_.includes(id) || known_.includes("all") || this.pointer.open) return;
    store.set(LESSONS, [...known_, id]);
    this.hold = true;
    void this.pointer.show({ button: "Got it", ...step }).then(() => (this.hold = false));
  }
  /** What the marks on the chart mean. */
  private mapKey(): void {
    const row = (art: string, text: string): string => `<svg viewBox="0 0 44 30">${art}</svg><span>${text}</span>`;
    this.sheet(
      `<h2>What’s on the map</h2><div class="key">
      ${row('<path d="M4 24L20 8L40 18" fill="none" stroke="#c8321f" stroke-width="3"/><circle cx="20" cy="8" r="4.5" fill="#fff" stroke="#c8321f" stroke-width="2.5"/>', "<b>Your route.</b> Pull it to bend it. Tap a white dot to take the bend out.")}
      ${row('<path d="M0 9Q22 3 44 9M0 23Q22 17 44 23" fill="none" stroke="#2f7d70" stroke-width="1.6" stroke-dasharray="3 3"/><path d="M0 9Q22 3 44 9V23Q22 17 0 23Z" fill="#2f7d7033"/>', "<b>Shipping lane.</b> With your signal on, you’re one ship among many here.")}
      ${row('<rect x="17" width="10" height="30" fill="#fff"/><path d="M22 0V30" stroke="#1d2a33" stroke-width="1.8"/>', "<b>Satellite.</b> It sweeps across on a timetable and photographs any dark ship in the open.")}
      ${row('<ellipse cx="22" cy="15" rx="17" ry="10" fill="#5d86a04d" stroke="#47708c"/>', this.trip.v.sea.bergs ? "<b>Iceberg.</b> Close beside it you’re hidden. The white middle is solid." : "<b>Cloud.</b> Under it, satellites can’t see you.")}
      ${row('<ellipse cx="22" cy="15" rx="18" ry="10" fill="none" stroke="#c8321f88" stroke-width="1.5" stroke-dasharray="4 4"/><path d="M22 5l14-4v11z" fill="#c8321f44"/><path d="M28 5l-9-4v8z" fill="#c8321f"/>', "<b>Patrol.</b> The dotted loop is the path it repeats all night. The pink cone is what it can see. Slide the time to see where it will be.")}
      ${row('<circle cx="22" cy="15" r="12" fill="none" stroke="#c8321f" stroke-width="2" stroke-dasharray="6 5"/>', "<b>Last seen here.</b> A patrol somewhere in this circle. Nobody knows where.")}
      ${row('<path d="M36 0A30 30 0 0136 30" fill="none" stroke="#8a6d2f" stroke-width="2" stroke-dasharray="3 4"/>', "<b>Port radar.</b> Inside it, a ship with no signal is noticed.")}
      ${row('<path d="M10 2h12v6l-6 7-6-7z" fill="#1f6b5c"/><path d="M26 2h12v6l-6 7-6-7z" fill="#c8321f"/>', "<b>Pins.</b> Where you’ll be when something passes. Green is safe, red is trouble.")}
      ${row('<circle cx="22" cy="15" r="10" fill="#b9b08f"/>', "<b>Islands.</b> Your line can’t cross them.")}
      </div><button class="go" id="next">Back to the chart</button>`,
      { next: () => ($("sheet").hidden = true) },
    );
  }

  private ease(): void {
    this.portLook();
    const pick = (ease: Ease) => (): void => {
      sound.start();
      this.run = "story";
      this.c = newCampaign(ease);
      store.set(SAVE, null);
      store.set(SEA, this.c);
      this.cargo();
    };
    this.sheet(
      `<h2>How rough should it be?</h2><p>Four seas, eight nights each. Your progress is saved after every night.</p>
      <button class="alt" id="calm"><b>Calm</b>Patrols see less far, it takes three photos to catch you, and the mate helps with the chart whenever you ask.</button>
      <button class="alt" id="fair"><b>Fair</b>Two photos and you’re caught. The mate has two ideas a night.</button>
      <button class="alt" id="hard"><b>Rough</b>Patrols see farther, and the mate has one idea a night. For people who read tide tables for fun.</button>`,
      { calm: pick("calm"), fair: pick("fair"), hard: pick("hard") },
    );
  }
  /** Starts at any night with a ship to match. Only the UI tests use this; no button leads here. */
  startAt(sea: SeaId, night: number): void {
    sound.start();
    this.run = "story";
    const n = ORDER.indexOf(sea);
    this.c = { ...newCampaign(), sea, night, money: n * 30_000 + 20_000, crew: n ? { ines: 1, bako: 1, ...(n > 1 ? { lune: 1, tam: 1 } : {}) } : {}, fittings: n ? ["engine"] : [], sel: n * 2, navy: n, scenes: n ? ["ines", "doctor", "bako", "bank", "lune", "tam"] : [] };
    store.set(SEA, this.c);
    this.cargo();
  }

  private newTrip(v: Voyage, cargo: CargoId, pay: number): Trip {
    return { v, cargo, pay, used: { radio: false, weather: false }, tank: this.c.fittings.includes("tank"), lune: this.c.crew.lune !== undefined, mercy: cargo === "medicine", darkFor: 0, cloudsUsed: 0, ghostsUsed: 0, autoOn: false, helped: false, passed: false, rescue: null, caught: 0, waited: 0, boardings: 0, dawn: false, told: new Set(), hints: hintsFor(this.c), before: null, slow: null };
  }
  private portLook(): void {
    $("warn").hidden = true;
    this.mode = "port";
    this.look("port");
    this.say("");
  }
  private owed(): string {
    if (this.run !== "story") return "";
    const due = dueOf(this.c);
    const left = 8 - this.c.night;
    return `<div><div class="money"><span>${money(this.c.money)} in the bank</span><span>${money(due)} due in ${count(left, "night", "nights")}</span></div><div class="owe"><i style="width:${clamp(this.c.money / due, 0, 1) * 100}%"></i></div></div>`;
  }

  private cargo(): void {
    this.portLook();
    const { c } = this;
    const night = nightOf(c);
    const last = c.log[c.log.length - 1];
    const ids = offers(c);
    const where = this.run === "endless" ? `Endless night ${this.nights + 1}, ${SEAS[c.sea].name}` : `${SEAS[c.sea].name}, night ${c.night + 1} of 8`;
    this.sheet(
      `<p>${where}: ${night.title}. ${night.sky}.</p>${c.strikes ? `<p><b>Seized ${c.strikes} of ${strikeLimit(c)} times in this sea.</b></p>` : ""}<p class="intro">${BROKER[c.sea][c.night]}</p>${c.tonight ? `<div class="news">Tonight: ${c.tonight.text}</div>` : ""}<h2>What will you carry?</h2>${this.owed()}
      ${ids.map((id) => `<button class="alt" id="cargo-${id}"><b>${CARGO[id].name}, ${money(payFor(c, id))}</b>${last?.cargo === id && !last.seized ? "The market’s still full from last night, so it pays less. " : ""}${CARGO[id].note}</button>`).join("")}`,
      Object.fromEntries(ids.map((id) => [`cargo-${id}`, () => {
        sound.start();
        this.plan(id);
      }])),
    );
  }

  /** In port: somebody may want a word before you get to the shipyard. */
  private ashore(): void {
    const { c } = this;
    const scene = this.run === "story" ? sceneFor(c, nightNumber(c)) : null;
    if (!scene) return this.yard();
    this.portLook();
    this.sheet(
      `<p>${SEAS[c.sea].from.name}, in port between nights. Someone wants a word, and your answer changes something.</p><h2>${scene.who}</h2><p>${scene.text}</p>${scene.choices.map((x, i) => `<button class="alt" id="choice-${i}"><b>${x.say}</b>${x.note ?? ""}</button>`).join("")}`,
      Object.fromEntries(scene.choices.map((x, i) => [`choice-${i}`, () => {
        const before = structuredClone(c);
        x.does(c);
        const news = changes(before, c);
        c.scenes.push(scene.id);
        this.save();
        sound.chord([330, 392], 0.04);
        this.sheet(`<p>${x.reply}</p>${news.length ? `<div class="news">${news.join("<br>")}</div>` : ""}<button class="go" id="next">To the shipyard</button>`, { next: () => this.yard() });
      }])),
    );
  }

  private yard(): void {
    this.portLook();
    const { c } = this;
    const { learned } = c;
    const knows = [c.file && `she has ${count(c.file, "photo", "photos")} of your ship`, learned.ghost && "she checks ghosts", learned.cloud && (c.sea === "ice" ? "she looks behind icebergs" : "she sees through cloud"), learned.exitX !== null && "she knows where you leave the lane"].filter(Boolean);
    const ids = stock(c);
    const mood = (id: CrewId): string => ((c.crew[id] ?? 0) >= 3 ? "devoted" : (c.crew[id] ?? 0) >= 0 ? "content" : "unhappy");
    const crew = (Object.keys(c.crew) as CrewId[]).map((id) => `${CREW[id].name} (${CREW[id].job}), ${mood(id)}`);
    const full = c.fittings.length >= SLOTS;
    this.sheet(
      `<h2>The shipyard</h2>${this.owed()}
      <p>${c.fittings.length ? `Fitted, ${c.fittings.length} of ${SLOTS} places:` : `Nothing fitted yet. There’s room for ${SLOTS} things.`}</p>
      ${c.fittings.length ? `<div class="chipsrow">${c.fittings.map((id) => `<button id="strip-${id}">${YARD[id].name}<small>sell, ${money(YARD[id].cost / 2)}</small></button>`).join("")}</div>` : ""}
      ${full ? "<p>The ship is full. Sell something to make room.</p>" : ""}
      ${ids.map((id) => `<button class="alt" id="yard-${id}" ${canBuy(c, id) && (id !== "name" || knows.length) ? "" : "disabled"}><b>${YARD[id].name}, ${money(YARD[id].cost)}</b>${YARD[id].up} <i>${YARD[id].down}</i></button>`).join("")}
      ${this.run === "story" ? `<p>${sides(c).map((x) => `<b>${x.name}</b> ${x.text}`).join("<br>")}</p>` : ""}${crew.length ? `<p>Aboard: ${crew.join("; ")}.</p>` : ""}<p>${knows.length ? `What Renn knows: ${knows.join("; ")}.` : "Captain Renn knows nothing about you."}</p><button class="go" id="next">Find a cargo</button>${c.diary.length ? `<button class="alt" id="diary"><b>Read the ship’s log</b></button>` : ""}`,
      {
        next: () => this.cargo(),
        diary: () => this.diary(),
        ...Object.fromEntries(ids.map((id) => [`yard-${id}`, () => {
          if (!buy(c, id)) return;
          sound.chord([330, 440]);
          this.save();
          this.yard();
        }])),
        ...Object.fromEntries(c.fittings.map((id: FittingId) => [`strip-${id}`, () => {
          strip(c, id);
          sound.tone(300, 0.2, "triangle", 0.06, 200);
          this.save();
          this.yard();
        }])),
      },
    );
  }

  /** Everything you've read so far, latest first. */
  private diary(): void {
    this.sheet(
      `<h2>The ship’s log</h2><button class="alt" id="back"><b>Back to the shipyard</b></button>${[...this.c.diary].reverse().map((d) => `<p>${d.night}</p><div class="news">${d.news}</div>${d.renn ? `<div class="log"><b>From Captain Renn’s log</b>${d.renn}</div>` : ""}`).join("")}`,
      { back: () => this.yard() },
    );
  }

  // ---------- The other two modes ----------
  private daily(): void {
    sound.start();
    const run = dailyRun(new Date());
    this.day = run.day;
    const done = this.shelf.daily[run.day];
    this.portLook();
    this.sheet(
      `<p>${run.day}</p><h2>Tonight’s run</h2><p>${SEAS[run.c.sea].name}, ${nightOf(run.c).title}. The same night for everyone, and one try at it. A new one comes tomorrow.</p>
      ${done === undefined ? `<button class="go" id="start">Carry ${CARGO[run.cargo].name.toLowerCase()}</button>` : `<div class="sum"><div><b>${done}</b>out of 100</div></div><p>You’ve sailed tonight’s.</p>`}<button class="alt" id="back"><b>Back</b></button>`,
      {
        back: () => this.title(),
        start: () => {
          this.run = "daily";
          this.c = run.c;
          this.plan(run.cargo);
        },
      },
    );
  }
  private endless(): void {
    sound.start();
    this.portLook();
    const best = this.shelf.endless;
    this.sheet(
      `<h2>Endless nights</h2><p>A different sea every night, and Renn learns from all of them. It ends the first time your cargo is seized.</p>${best ? `<p>Your best: ${count(best, "night", "nights")}.</p>` : ""}<button class="go" id="start">Put to sea</button><button class="alt" id="back"><b>Back</b></button>`,
      {
        back: () => this.title(),
        start: () => {
          this.run = "endless";
          this.nights = 0;
          this.c = endlessStart(Math.random);
          this.cargo();
        },
      },
    );
  }

  // ---------- Chart ----------
  plan(cargo: CargoId): void {
    $("warn").hidden = true;
    const { c } = this;
    this.paused = false;
    const v = prepare(c, cargo);
    if (this.run === "practice") Object.assign(v, { patrols: [], surprises: [] });
    sound.music(c.sea, "chart");
    this.trip = this.newTrip(v, cargo, payFor(this.c, cargo));
    this.mode = "chart";
    this.look("ch");
    $("sheet").hidden = true;
    if (this.run === "story" && nightNumber(c) === 1) this.trip.before = structuredClone(c);
    this.chart.open(v, firstLine(v), {
      ...this.help(),
      title: this.run === "story" ? `Night ${nightNumber(c)}: draw your route` : this.run === "practice" ? "Tutorial" : "Draw your route",
      note: NEW[c.sea]?.[c.night] ?? "",
      sea: false,
      teach: this.run === "story" && nightNumber(c) === 1,
      standing: this.c.standing === "ghost" && !v.night.ghost ? "ask" : this.c.standing,
      onStanding: (s: Standing) => (this.c.standing = s),
      onSail: (route) => {
        sound.start();
        sound.chord([262, 330, 392]);
        setRoute(v, route);
        this.view.reset(v);
        this.bank = 0;
        this.toSea();
        this.say("");
      },
    });
  }
  /** What the chart needs to know about photos and the mate's help. */
  private help(): Pick<ChartOptions, "tip" | "onZoom" | "lesson" | "limit" | "photos" | "hints" | "whole" | "onHint"> {
    const { trip, c } = this;
    return { tip: this.run !== "practice" && !store.get<boolean>(ZOOMED), onZoom: () => store.set(ZOOMED, true), limit: photoLimit(c), photos: trip.v.photos, lesson: this.run === "practice", hints: trip.hints, whole: c.ease === "calm", onHint: () => (trip.hints -= 1) };
  }
  private toSea(): void {
    this.mode = "sea";
    this.setFast(false);
    sound.music(this.c.sea, "sea");
    this.look("");
    this.showButtons();
  }
  private redraw(): void {
    const { v } = this.trip;
    this.closeOrders();
    this.mode = "chart";
    this.look("ch");
    this.chart.open(v, redrawn(v, Math.random), {
      ...this.help(),
      title: "Redraw your line", sea: true, teach: false, standing: this.c.standing, onStanding: () => undefined,
      onSail: (route) => {
        setRoute(v, route);
        this.toSea();
      },
    });
  }

  // ---------- At sea ----------
  private get free(): boolean {
    return this.mode === "sea" && !this.paused && !this.trip.slow;
  }
  toggleSignal(): void {
    if (!this.free) return;
    const { v } = this.trip;
    if (v.ghost) return this.say("Your ghost is using the signal.");
    v.signal = !v.signal;
    $("say").hidden = true;
    if (v.signal) sound.tone(880, 0.16, "sine", 0.08);
    else sound.tone(420, 0.5, "sine", 0.08, 70);
    this.showButtons();
  }
  ghost(): void {
    if (!this.free || !castGhost(this.trip.v)) return;
    this.trip.ghostsUsed += 1;
    sound.chord([1320, 990, 1320, 660], 0.04);
    this.say(this.c.learned.ghost ? "Your ghost sails on. Renn isn’t fooled." : "Your ghost sails on. They’ll chase that.", 3);
    this.showButtons();
  }

  frame(seconds: number): void {
    this.learn();
    if (this.mode === "chart") return this.chart.draw(seconds);
    const { trip } = this;
    if (trip.caught > 0 && this.mode === "sea") {
      // The night is over; give the photo a moment before saying so
      trip.caught -= seconds;
      if (trip.caught <= 0) return this.morning(true);
    }
    if (this.mode === "sea" && !this.paused) {
      if (!trip.slow && !this.hold && (this.sayFor -= seconds) <= 0) $("say").hidden = true;
      this.bank += seconds * (this.hold ? 0 : trip.slow ? 0.02 : this.fast ? 3 : 1);
      while (this.bank >= TICK && this.mode === "sea" && !this.paused) {
        this.bank -= TICK;
        this.step();
      }
    }
    const pick = trip.slow?.orders.find((o) => o.id === trip.slow!.pick) ?? null;
    this.view.draw({ v: trip.v, part: this.mode === "sea" ? clamp(this.bank / TICK, 0, 1) : 1, seconds, scene: this.mode === "title" ? "title" : "sail", order: pick, slow: trip.slow !== null });
    if (this.mode === "sea") {
      this.showButtons();
      this.warning();
      sound.tension = trip.v.patrols.some((p) => p.mode === "chase") ? 1 : trip.v.signal ? 0 : 0.5;
    }
  }

  /** One tick of the night, and what the crew makes of it. */
  private step(): void {
    const { trip } = this;
    const { v } = trip;
    const me = shipAt(v);
    if (trip.autoOn && inLane(v.sea, me) && !v.signal && !v.ghost) {
      trip.autoOn = false;
      v.signal = true;
      sound.tone(880, 0.16, "sine", 0.08);
    }
    if (!v.signal && !v.ghost) trip.darkFor += TICK;
    // Left waiting at the quay, the pilot sees to it
    trip.waited = this.atDock() ? trip.waited + TICK : 0;
    if (trip.waited > 5) {
      v.signal = true;
      this.say(`${v.sea.to.name}’s pilot came aboard and switched your signal on himself.`, 4);
    }
    // A night has an end, so no chase can go on for ever
    if (now(v) > DAWN.over) {
      trip.dawn = true;
      return void this.caught("The sun’s up. There you are, in front of everybody.");
    }
    const passes = v.passes;
    const ghost = v.ghost;
    if (trip.rescue && dist(me, trip.rescue) < 40) {
      trip.rescue = null;
      trip.helped = true;
      sound.chord([392, 494, 587], 0.05);
      this.say("They’re aboard. Two fishermen, and a dog nobody mentioned.", 5);
      this.late("They’re aboard, but ");
    }
    this.view.beforeTick(v);
    const events = tick(v);
    if (v.passes > passes) sound.noise(1.6, 0.05, 700);
    if (ghost && !v.ghost) this.say("Your ghost has faded.", 2.5);
    this.coach(v);
    for (const e of events) if (this.happened(e)) return;
  }

  private coach(v: Voyage): void {
    const me = shipAt(v);
    const t = now(v);
    const left = v.night.sat - (t % v.night.sat);
    if (left < 3.5 && left + TICK >= 3.5) {
      sound.tone(1180, 0.1, "square", 0.03);
      sound.tone(1180, 0.1, "square", 0.03, 1180, 0.18);
      if (this.run !== "practice" && nightNumber(this.c) < 3) this.tell("sat", "Satellite coming. Dark ships need to be under a cloud.", 5);
    }
    if (v.signal && Math.floor(t / 2.4) !== Math.floor((t - TICK) / 2.4)) sound.tone(1400, 0.07, "sine", 0.025);
    if (v.signal && !inLane(v.sea, me) && me.stop === undefined) this.tell("offlane", "You’re broadcasting outside the lane. Turn your signal off.", 5);
    if (this.run !== "practice" && v.night.ghost && t > 0.6)
      this.first("ghost", { title: "New: cast a ghost", text: `It sends out a fake copy of your ship. Your own signal goes dark, and patrols chase the fake for about ${GHOST.seconds} seconds while you slip away. Then it needs time to recharge.`, at: () => $("ghost").getBoundingClientRect() });
  }

  /** Returns true when the tick's remaining events no longer matter. */
  private happened(e: SeaEvent): boolean {
    const { trip } = this;
    const { v } = trip;
    // Trouble deserves your full attention.
    if (e.kind === "seen" || e.kind === "board" || e.kind === "surprise" || e.kind === "aground" || e.kind === "drone") this.setFast(false);
    switch (e.kind) {
      case "satellite":
        if (e.how === "open") {
          this.view.photo(v.photos, photoLimit(this.c));
          sound.noise(0.25, 0.14, 5000);
          const left = photoLimit(this.c) - v.photos;
          const free = trip.cargo === "empty";
          this.say(free ? "Photographed. Good. That’s what you’re out here for." : left > 1 ? "Photographed from orbit. That costs you, and a patrol is coming to look." : "Photographed. One more, and it’s over.", 6);
          if (!free && left <= 0) return this.caught();
        } else if (e.how === "cloud") {
          trip.cloudsUsed += 1;
          this.say(v.sea.bergs ? "Just another iceberg. They missed you." : "Nothing but cloud. They missed you.", 2.5);
        } else if (e.how === "fleet") this.say("One more boat among the fishing fleet. They missed you.", 2.5);
        return false;
      case "radar":
        sound.tone(620, 0.2, "square", 0.03, 560);
        this.tell("radar", "Port radar sees a ship with no signal. Turn it on, or get out of range.", 5);
        return false;
      case "reported":
        this.say(`${e.by} radioed in a ship with no signal.`);
        return false;
      case "found":
        if (!trip.slow) this.say("There’s the missing patrol.", 2.5);
        return false;
      case "lost":
        if (!v.signal) this.say("You’ve lost them.", 2.5);
        return false;
      case "seen":
        this.spotted(e.patrol);
        return true;
      case "board":
        this.boarded(e.patrol);
        return true;
      case "loaded": {
        sound.chord([392, 523, 659]);
        const more = v.night.stops[v.stopsDone];
        this.say(more ? `Half sold. Now the ${more.name.toLowerCase()}.` : `Paid. Now get back in the lane, signal on, and into ${v.sea.to.name}.`, 6);
        return false;
      }
      case "arrived":
        this.morning(false);
        return true;
      case "drone":
        sound.tone(980, 0.3, "sawtooth", 0.04, 700);
        this.say("A drone has seen you. It’s calling a patrol.");
        return false;
      case "aground":
        this.view.shake = 0.8;
        sound.noise(0.6, 0.16, 300);
        this.say(v.sea.bergs ? "Ice against the hull. We’re stopped." : "We’re aground. We’ll have to wait for water.", 5);
        return false;
      case "surprise":
        return this.surprise(e.what);
    }
  }

  /** The photo that proves it: the night ends here. */
  private caught(why = "That’s proof. They know it’s you."): boolean {
    this.trip.caught = 2.2;
    this.paused = true;
    this.view.shake = 0.8;
    this.say(why, 9);
    sound.chord([262, 196, 131, 98], 0.09);
    return true;
  }

  /** After a delay: if the plan no longer fits the satellites, say so, and what to do about it. */
  private late(before = ""): void {
    const { v } = this.trip;
    if (!forecast(v, v.route.slice(v.leg), false, false).open) return;
    this.say(`${before}${before ? "you" : "You"}’re late for your satellites. Tap Orders and redraw the line.`, 9);
    sound.tone(520, 0.25, "triangle", 0.06, 390);
  }

  // ---------- Surprises ----------
  private surprise(what: SurpriseKind): boolean {
    const { trip } = this;
    const { v } = trip;
    const late = (route: readonly unknown[]): string => `${Math.max(0, Math.round((route.length - (v.route.length - v.leg)) * TICK))}s late`;
    if (what === "wind") {
      windUp(v, v.sea.bergs ? 1.6 : 2);
      sound.noise(1.2, 0.07, 500);
      this.say(v.sea.bergs ? "The current’s shifting. The ice is on the move." : "The wind’s up. Every cloud is moving faster than the chart said.", 5);
      return false;
    }
    if (what === "stray") {
      stray(v);
      sound.tone(440, 0.4, "triangle", 0.05, 520);
      this.say("Radio chatter ahead. A patrol that isn’t on the chart.", 5);
      return false;
    }
    if (trip.slow) return false;
    this.paused = true;
    const on = (): void => {
      this.paused = false;
      $("sheet").hidden = true;
    };
    if (what === "engine") {
      sound.noise(0.5, 0.1, 200);
      if (this.c.crew.bako) {
        this.paused = false;
        this.say("The engine coughed. Bako hit something with a spanner, and it stopped coughing.", 5);
        return false;
      }
      this.sheet(
        `<p>From the engine room</p><h2>“She’s losing oil, captain.”</h2><p>Every satellite on your chart was timed for a healthy engine.</p>
        <button class="alt" id="mend"><b>Stop and mend it</b>Dead in the water for 7 seconds, and quiet.</button><button class="alt" id="limp"><b>Nurse her home</b>Keep moving, but everything from here takes a quarter longer.</button>`,
        { mend: () => { mend(v, 7); on(); this.late(); }, limp: () => { limp(v); on(); this.late(); } },
      );
      return true;
    }
    const next = v.route[Math.min(v.leg + 45, v.route.length - 1)]!;
    // Somewhere beside the line that can be reached without hitting anything
    const beside = [130, -130, 90, -90, 60, -60].map((dy) => ({ x: next.x + 40, y: clamp(next.y + (v.south ? dy : -dy), 90, 1410) }));
    const spot = beside.find((p) => !forecast(v, detour(v, p, 4), false, false).rocks) ?? { x: next.x, y: next.y };
    const route = detour(v, spot, 4);
    this.sheet(
      `<p>On the emergency channel</p><h2>“We’re taking on water. Anyone. Please.”</h2><p>A small boat, a little way off your line. Nobody else has answered.</p>
      <button class="alt" id="help"><b>Go to them</b>${late(route)}, and off your line.</button><button class="alt" id="pass"><b>Sail on</b>You were never here.</button>`,
      {
        help: () => {
          setRoute(v, route);
          trip.rescue = spot;
          on();
          this.say("Coming about. They’ve put a lantern up.", 4);
        },
        pass: () => {
          trip.passed = true;
          on();
          this.say("The channel goes quiet after a while.", 4);
        },
      },
    );
    return true;
  }

  // ---------- Orders ----------
  private spotted(patrol: number): void {
    this.view.shake = 0.3;
    sound.tone(440, 0.5, "sawtooth", 0.05, 660);
    const { standing } = this.c;
    if (this.trip.slow) return;
    if (standing !== "ask") {
      const order = ordersFor(this.trip.v).find((o) => o.id === standing);
      if (order) {
        this.give(order);
        return this.say(`Standing order: ${STANDING[standing].toLowerCase()}.`, 3);
      }
    }
    this.openOrders(patrol);
  }
  openOrders(patrol: number | null): void {
    if (!this.free) return;
    const orders = ordersFor(this.trip.v);
    // Nothing is chosen for you: reading the options is the decision.
    this.trip.slow = { patrol, orders, pick: null };
    if (patrol !== null) this.first("orders", { title: "They’ve seen you", text: "Time has almost stopped. Each button says what will happen if you pick it: red ends badly, green gets you away. Pick one, then confirm it below.", at: () => $("orders").getBoundingClientRect() });
    this.look("sl");
    sound.tone(220, 0.9, "sine", 0.09, 70);
    this.showOrders();
  }
  private outcome(o: Order): string {
    const { forecast: f } = o;
    const chased = this.trip.slow!.patrol !== null;
    if (f.boarded) return `They board you in ${Math.max(1, Math.round(f.boarded.t - now(this.trip.v)))}s`;
    const first = !chased ? (f.seen.length ? "A patrol sees you" : "Nobody sees you") : f.chased ? "They keep after you" : f.seen.length ? "You lose them, then you’re seen again" : "You lose them";
    return [first, f.open ? count(f.open, "satellite sees you", "satellites see you") : "", o.late > 1 ? `${Math.round(o.late)}s late` : ""].filter(Boolean).join(", ");
  }
  private orderName(id: OrderId): string {
    return id === "cloud" && this.trip.v.sea.bergs ? "Run for an iceberg" : ORDERS[id];
  }
  private showOrders(): void {
    const slow = this.trip.slow!;
    const { patrol, pick } = slow;
    const order = (Object.keys(ORDERS) as OrderId[]).flatMap((id) => slow.orders.find((o) => o.id === id) ?? []);
    const who = patrol === null ? "Change of plan?" : `${this.trip.v.patrols[patrol]!.renn ? "Renn has seen you" : "A patrol has seen you"}. Orders, captain?`;
    const box = $("orders");
    box.hidden = false;
    box.innerHTML = `<h2>${who}</h2><div class="list">
      ${order.map((o) => `<button id="order-${o.id}" class="${o.forecast.boarded || o.forecast.open ? "bad" : ""} ${pick === o.id ? "sel" : ""}"><b>${this.orderName(o.id)}</b>${this.outcome(o)}</button>`).join("")}
      ${patrol === null ? "" : `<button id="order-board" class="${pick === "board" ? "sel" : ""}"><b>Let them board</b>Talk your way out of it</button>`}</div>
      <div class="row"><button class="alt" id="redraw">Redraw the line</button><button class="go" id="give" ${pick ? "" : "disabled"}>${!pick ? "Choose an order" : pick === "board" ? "Let them board" : this.orderName(pick)}</button></div>`;
    for (const id of [...order.map((o) => o.id), "board" as const]) {
      const b = document.getElementById(`order-${id}`);
      if (b) b.onclick = () => {
        slow.pick = id;
        sound.tone(600, 0.04, "triangle", 0.04);
        this.showOrders();
      };
    }
    $("redraw").onclick = () => this.redraw();
    $("give").onclick = () => {
      const chosen = slow.orders.find((o) => o.id === slow.pick);
      this.closeOrders();
      if (chosen) this.give(chosen);
      else this.boarded(patrol!);
    };
  }
  private closeOrders(): void {
    this.trip.slow = null;
    $("orders").hidden = true;
    this.look("");
  }
  private give(o: Order): void {
    const { trip } = this;
    const { v } = trip;
    setRoute(v, o.route);
    trip.autoOn = o.id === "lane";
    if (o.id === "cloud") trip.cloudsUsed += 1;
    sound.chord([330, 440], 0.05);
    if (o.id === "ghost") this.ghost();
    else this.say({ cloud: v.sea.bergs ? "Hard over. Making for the iceberg." : "Hard over. Making for the cloud.", crowd: "Slipping in among the boats.", lane: "Back to the lane. Signal on as soon as we’re in it.", still: "Engines stopped. Nobody speaks.", hold: "Steady as she goes." }[o.id], 3);
  }

  // ---------- Boarded ----------
  private boarded(patrol: number): void {
    const { trip, c } = this;
    const { v } = trip;
    if (trip.slow) this.closeOrders();
    this.paused = true;
    sound.chord([196, 185], 0.09);
    const renn = v.patrols[patrol]!.renn;
    const me = shipAt(v);
    const cloudy = v.clouds.some((q) => dist({ x: cloudX(q, now(v)), y: q.y }, me) < 300);
    // Every boarding tonight costs more than the last
    trip.boardings += 1;
    const share = bribeShare(trip.cargo) * trip.boardings;
    const cost = Math.round(trip.pay * share);
    const old = (k: "radio" | "weather"): boolean => trip.used[k] || (renn && c.heard[k]);
    const end = (ok: boolean, text: string): void => {
      if (ok) sound.chord([392, 523], 0.05);
      else sound.chord([262, 196, 131], 0.08);
      this.sheet(`<h2>${ok ? "They let you go" : "Cargo seized"}</h2><p>${text}</p><button class="go" id="next">${ok ? "Start engines" : "Morning"}</button>`, {
        next: () => {
          if (!ok) return this.morning(true);
          letGo(v, patrol);
          this.paused = false;
          $("sheet").hidden = true;
        },
      });
    };
    const fail = (text: string): void => {
      if (!trip.mercy) return end(false, text);
      trip.mercy = false;
      end(true, "A young sailor opens a box, reads the label, and closes it again. “My son takes these,” she says. “Go. Before I think about it.”");
    };
    const excuse = (k: "radio" | "weather", good: boolean, yes: string, no: string) => (): void => {
      const stale = old(k);
      trip.used[k] = c.heard[k] = true;
      if (good && !stale) end(true, yes);
      else fail(stale ? "“That again.” Nobody laughs." : no);
    };
    const known = (k: "radio" | "weather", fresh: string): string => (trip.used[k] ? "You’ve used this tonight." : old(k) ? "She’s heard this one before." : fresh);
    this.sheet(
      `<p>${renn ? "Captain Renn comes aboard herself" : "A patrol officer comes aboard"}</p><h2>“Your signal dropped for ${Math.round(trip.darkFor)} seconds. Explain.”</h2>
      <p>They have <b>${v.photos ? `${count(v.photos, "satellite photo", "satellite photos")} of you` : "no photos of you"}</b>. The sky here is <b>${cloudy ? "cloudy" : "clear"}</b>.${renn && (c.heard.radio || c.heard.weather) ? " Renn has read every report about you." : ""}</p>
      <button class="alt" id="say-radio"><b>“The radio is broken.”</b>${known("radio", !renn && c.fittings.includes("papers") ? "Your forged logbook backs you up." : "Works if they have no photo.")}</button>
      <button class="alt" id="say-weather"><b>“We went round the weather.”</b>${known("weather", trip.cargo === "people" ? "Not with eleven people below." : v.sea.bergs ? "Works if there’s ice nearby." : "Works if there’s cloud nearby.")}</button>
      ${trip.tank ? `<button class="alt" id="say-search"><b>“Search the ship.”</b>Your hidden tank will hold. Once a night.</button>` : ""}
      ${trip.lune ? `<button class="alt" id="say-lune"><b>Let Lune show her papers</b>Once a night.</button>` : ""}
      <button class="alt" id="say-pay" ${share > 0.9 ? "disabled" : ""}><b>Leave ${money(cost)} on the chart table</b>${share > 0.9 ? "They’ve had enough of your money tonight." : trip.boardings > 1 ? "Works, but the price goes up every time." : "Always works."}</button>`,
      {
        "say-radio": excuse("radio", v.photos === 0 || (!renn && c.fittings.includes("papers")), "A tap on the radio. It crackles. “Get it fixed.”", "The photograph goes on the table. It’s a good photograph."),
        "say-weather": excuse("weather", cloudy && trip.cargo !== "people", "A long look up at the cloud. “Fine. Stay in the lane.”", trip.cargo === "people" ? "Somebody coughs, below. Nobody aboard is supposed to have a cough." : "A long look at the stars. All of them are visible."),
        "say-search": () => {
          trip.tank = false;
          end(true, `Every hatch is opened. ${renn ? "Captain Renn" : "The officer"} knocks on the tank and hears sea water.`);
        },
        "say-lune": () => {
          trip.lune = false;
          end(true, "Lune produces eleven documents and a stamp. By the sixth, they’re apologising to her.");
        },
        "say-pay": () => {
          trip.pay -= cost;
          end(true, "The chart table is empty when they leave. So is a little of your pay.");
        },
      },
    );
  }

  // ---------- Morning ----------
  private morning(seized: boolean): void {
    if (this.run === "practice") {
      // The lesson notices, and ends it
      this.mode = "port";
      return;
    }
    const { trip, c } = this;
    const { v, cargo } = trip;
    const { sea, night } = c;
    this.paused = false;
    if (trip.slow) this.closeOrders();
    this.portLook();
    sound.music(sea, "port");
    const done = finishNight(c, { cargo, seized, pay: trip.pay, photos: v.photos, heat: v.heat, cloudsUsed: trip.cloudsUsed, ghostsUsed: trip.ghostsUsed, exitX: v.exitX, helped: trip.helped, passed: trip.passed || trip.rescue !== null });
    this.nights += 1;
    if (this.run === "daily") return this.dailyDone(seized);
    const log = rennLog(c, sea, night, done, seized);
    const news = seized ? "They kept the cargo." : newsFor(c, sea, night, cargo);
    c.diary.push({ night: `${SEAS[sea].name}, night ${night + 1}. ${CARGO[cargo].name}`, news, renn: log });
    this.save();
    if (!seized) sound.chord([523, 659, 784, 1046]);
    if (seized && this.run === "story") return this.failed();
    const over = this.run === "endless" && seized;
    const bill = this.run === "story" && seaDone(c);
    this.sheet(
      `<h2>${seized ? "They kept the cargo" : `Docked at ${v.sea.to.name}`}</h2>${seized ? "<p>That’s where the run ends.</p>" : `<div class="news">${news}</div>`}
      <div class="sum"><div><b>${money(done.paid)}</b>paid</div><div><b>${v.photos}</b>${v.photos === 1 ? "photo" : "photos"} of you</div><div><b>${money(c.money)}</b>in the bank</div></div>
      ${done.bonus ? `<p>No photos, low heat. The broker added ${money(done.bonus)}.</p>` : done.cut ? `<p>A photo of your ship was on the buyer’s desk before you were. It cost you ${money(done.cut)}, and a copy went to Captain Renn.</p>` : ""}
      ${this.fileLine()}
      ${trip.helped ? "<p>Two fishermen and a dog are asleep in your mess room.</p>" : trip.rescue ? "<p>You said you were coming. You didn’t.</p>" : ""}
      ${done.gone.map((id) => `<p>${GOODBYE[id]}</p>`).join("")}
      ${log ? `<div class="log"><b>From Captain Renn’s log</b>${log}</div>` : ""}
      ${trip.before && v.photos ? `<button class="alt" id="practice"><b>Sail this night again</b>The first one’s practice. Nobody has to know.</button>` : ""}${this.run === "story" ? `<p class="saved">Saved on this device. You can close the game here.</p>` : ""}<button class="go" id="next">${over ? "That’s the run" : bill ? "Meet the bank" : this.run === "endless" ? "To the shipyard" : "Go ashore"}</button>`,
      {
        practice: () => {
          this.c = trip.before!;
          store.set(SAVE, null);
          this.plan(cargo);
        },
        next: () => (over ? this.endlessDone() : bill ? this.payBank() : this.onward()) },
    );
    if (log && this.run === "story") this.first("log", { title: "The morning after", text: "The paper shows what your cargo did. Captain Renn hunts you, and her log tells you what she has learned about you. Plan around it.", at: () => document.querySelector(".log")?.getBoundingClientRect() ?? null });
  }
  /** What the photos mean from now on. */
  private fileLine(): string {
    const { c } = this;
    if (!c.file || this.run === "daily") return "";
    const farther = Math.round(known(c) * 100);
    return `<p><b>Renn’s file on you: ${count(c.file, "photo", "photos")}.</b> Patrols know your ship from ${farther}% farther away${c.file >= FILE.patrol ? ", and an extra one is out looking for you" : ""}. A clean night takes one photo out. A new name for the ship empties it.</p>`;
  }
  /** The cargo was seized: this night isn't done until it's done. */
  private failed(): void {
    const { trip, c } = this;
    const { v } = trip;
    const limit = strikeLimit(c);
    const again = limit - c.strikes;
    sound.music(c.sea, "port");
    const why = trip.dawn ? "The sun came up with you still out there. They hardly had to look." : v.photos >= photoLimit(c) ? `${v.photos} photos from orbit, all of your ship. They met you with three boats and took everything.` : "They took the cargo, and were very polite about it.";
    if (!trip.before && again <= 0) return this.ending("taken");
    this.sheet(
      `<h2>Caught</h2><p>${why}</p>${trip.before ? "<p>The first night is practice. Nobody has to know about this one.</p>" : `<div class="news">${again === 1 ? "Next time, the Navy keeps the ship." : `${count(again, "more seizure", "more seizures")} in this sea, and the Navy keeps the ship.`}</div>${this.fileLine()}`}
      <button class="go" id="next">Sail this night again</button>${trip.before ? "" : `<button class="alt" id="yard"><b>To the shipyard first</b></button>`}`,
      {
        next: () => {
          if (trip.before) {
            this.c = trip.before;
            store.set(SAVE, null);
          }
          this.cargo();
        },
        yard: () => this.yard(),
      },
    );
  }
  private onward(): void {
    if (this.run === "endless") {
      endlessNext(this.c, this.nights, Math.random);
      return this.yard();
    }
    this.ashore();
  }

  /** The end of a sea: pay, and sail on to the next one. */
  private payBank(): void {
    const { c } = this;
    const bill = settle(c);
    if (bill.lost) return this.ending("lost");
    if (c.sea === "ring") return this.choose();
    const cross = CROSSING[c.sea]!;
    nextSea(c);
    this.save();
    store.set(SEA, c);
    sound.music(c.sea, "port");
    sound.chord([262, 330, 392, 523], 0.05);
    this.sheet(
      `<h2>${cross.title}</h2><p>${bill.paid ? `The man from the bank counts ${money(bill.due)} twice, and seems disappointed that it’s all there.` : `You can’t cover ${money(bill.due)}. The man from the bank takes what you have and will wait one more sea, for a price: ${money(c.overdue)} on top of the next payment. He won’t wait twice.`}</p><p>${cross.text}</p><button class="go" id="next">${SEAS[c.sea].name}</button>`,
      { next: () => this.ashore() },
    );
  }
  private choose(): void {
    const open = endingsOpen(this.c);
    this.sheet(
      `<p>Port Sel, morning</p><h2>The ship is paid for. What now?</h2>${open.map((id) => `<button class="alt" id="end-${id}"><b>${ENDINGS[id].choice}</b>${ENDINGS[id].note}</button>`).join("")}`,
      Object.fromEntries(open.map((id) => [`end-${id}`, () => this.ending(id)])),
    );
  }
  private ending(id: EndingId): void {
    this.mode = "over";
    this.look("port");
    const e = ENDINGS[id];
    const shelf = this.shelf;
    if (!shelf.endings.includes(id)) shelf.endings.push(id);
    store.set(SHELF, shelf);
    store.set(SAVE, null);
    sound.chord(id === "lost" || id === "taken" ? [262, 220, 196, 165] : [262, 330, 392, 523, 659], 0.06);
    this.sheet(
      `<h1>${e.title}</h1><p>${e.text}</p><div class="log"><b>From Captain Renn’s log</b>${e.log}</div><p>${shelf.endings.length} of ${Object.keys(ENDINGS).length} endings seen.</p>${id === "lost" || id === "taken" ? `<button class="go" id="again">Try ${SEAS[this.c.sea].name} again</button><button class="alt" id="next"><b>Back to the title</b></button>` : `<button class="go" id="next">Back to the title</button>`}`,
      {
        next: () => this.title(),
        again: () => {
          this.c = { ...newCampaign(), ...store.get<Campaign>(SEA) };
          this.save();
          this.ashore();
        },
      },
    );
  }

  private dailyDone(seized: boolean): void {
    const { v } = this.trip;
    const run = { seized, photos: v.photos, heat: v.heat, seconds: now(v), paid: this.trip.pay / payFor({ ...this.c, log: [] }, this.trip.cargo) };
    const { score, text } = shareText(this.day, v.sea.name, run);
    const shelf = this.shelf;
    shelf.daily = { [this.day]: score };
    store.set(SHELF, shelf);
    this.sheet(
      `<h2>${seized ? "They kept the cargo" : `Docked at ${v.sea.to.name}`}</h2><div class="sum"><div><b>${score}</b>out of 100</div><div><b>${v.photos}</b>${v.photos === 1 ? "photo" : "photos"}</div><div><b>${clockOf(now(v))}</b>at sea</div></div>
      <div class="log" id="share">${text.replaceAll("\n", "<br>")}</div><button class="go" id="copy">Copy result</button><button class="alt" id="back"><b>Back to the title</b></button>`,
      {
        back: () => this.title(),
        copy: () => void navigator.clipboard?.writeText(text).then(() => ($("copy").textContent = "Copied"), () => ($("copy").textContent = "Select the text above to copy it")),
      },
    );
  }
  private endlessDone(): void {
    const survived = this.nights - 1;
    const shelf = this.shelf;
    const record = survived > shelf.endless;
    if (record) store.set(SHELF, { ...shelf, endless: survived });
    this.mode = "over";
    this.sheet(
      `<h1>${count(survived, "night", "nights")}</h1><p>${record ? "Your longest run so far." : `Your longest is ${count(shelf.endless, "night", "nights")}.`} You finished with ${money(this.c.money)}.</p><button class="go" id="again">Put to sea again</button><button class="alt" id="back"><b>Back to the title</b></button>`,
      { back: () => this.title(), again: () => this.endless() },
    );
  }

  pause(): void {
    if (!this.free) return;
    this.paused = true;
    this.sheet(`<h2>Paused</h2><p>Engines idle. The satellites wait too.</p><button class="go" id="next">Keep going</button><button class="alt" id="quit"><b>Back to the title</b>${this.run === "daily" ? "Tonight’s run will start over." : "You’ll start this night again."}</button>`, {
      next: () => {
        this.paused = false;
        $("sheet").hidden = true;
      },
      quit: () => this.title(),
    });
  }

  // ---------- Buttons and bars ----------
  private showButtons(): void {
    const { v } = this.trip;
    const over = bandX(v) !== null;
    const left = v.night.sat - (now(v) % v.night.sat);
    $("sat").style.width = over ? "100%" : `${(1 - left / v.night.sat) * 100}%`;
    $("satT").textContent = over ? "Satellite overhead" : left < 3.5 ? `Satellite in ${Math.ceil(left)}` : "Satellite";
    $("heat").style.width = `${v.heat}%`;
    $("heatT").textContent = v.heat >= 100 ? "Heat: every patrol is hunting you" : v.heat > 60 ? "Heat: they’re looking" : "Heat";
    const wait = Math.ceil(v.ghostWait);
    const state = `${v.signal}|${v.ghost ? Math.ceil(v.ghost.left) : ""}|${wait}|${v.night.ghost}`;
    if (state === this.buttons) return;
    this.buttons = state;
    $("sig").className = v.signal ? "on" : "off";
    $("sig").innerHTML = v.signal ? "Signal on<small>everyone sees you</small>" : `Signal off<small>${v.ghost ? "ghost is broadcasting" : "you’re dark"}</small>`;
    const g = $<HTMLButtonElement>("ghost");
    g.hidden = !v.night.ghost;
    g.disabled = v.ghost !== null || wait > 0;
    g.innerHTML = `Cast ghost<small>${v.ghost ? `${Math.ceil(v.ghost.left)}s left` : wait ? `ready in ${wait}s` : "ready"}</small>`;
  }
}
