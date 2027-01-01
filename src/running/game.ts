// The run of the game: port, chart, sea, morning. Rules are in core/, pictures in view/.
import { CARGO, DEBT, YARD, buy, finishNight, newCampaign, payFor, sail as prepare, type Campaign, type CargoId, type Standing, type UpgradeId } from "./core/campaign.ts";
import { STRAIT } from "./core/nights.ts";
import { ordersFor, redrawn, type Order, type OrderId } from "./core/orders.ts";
import { TICK, clamp, dist, inLane, inRadar } from "./core/sea.ts";
import { BROKER, NEWS, ending, rennLog } from "./core/story.ts";
import { bandX, castGhost, cloudX, firstLine, letGo, now, risk, setRoute, shipAt, startVoyage, tick, type SeaEvent, type Voyage } from "./core/voyage.ts";
import { Chart, STANDING } from "./view/chart.ts";
import { SeaView } from "./view/seaView.ts";
import { sound } from "./view/sound.ts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const money = (v: number): string => `$${Math.round(v).toLocaleString("en-US")}`;
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const SAVE = "running-dark.run";
const BEST = "running-dark.best";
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
  mercy: boolean;
  darkFor: number;
  cloudsUsed: number;
  ghostsUsed: number;
  /** Turn the signal on by itself on reaching the lane. */
  autoOn: boolean;
  told: Set<string>;
  slow: { patrol: number | null; orders: Order[]; pick: OrderId | "board" } | null;
}
const ORDERS: Record<OrderId, string> = { cloud: "Run for cloud", ghost: "Cast a ghost", lane: "Run for the lane", still: "Cut the engines", hold: "Hold course" };
const ICON = {
  on: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8q4 4 0 8M18.5 5.5q7 6.5 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  off: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6m0-6l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
};

export class Game {
  mode: "title" | "port" | "chart" | "sea" | "over" = "title";
  paused = false;
  c: Campaign = newCampaign();
  trip!: Trip;
  readonly view = new SeaView($<HTMLCanvasElement>("c"));
  readonly chart = new Chart(this.view);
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
    addEventListener("pointerup", () => this.chart.drop());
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
    });
    document.addEventListener("visibilitychange", () => document.hidden && this.pause());
    $("pause").innerHTML = ICON.pause;
    $("pause").setAttribute("aria-label", "Pause");
    $("pause").onclick = () => this.pause();
    $("sig").onclick = () => this.toggleSignal();
    $("ghost").onclick = () => this.ghost();
    $("ask").onclick = () => this.openOrders(null);
    $("mute").onclick = () => {
      sound.on = !sound.on;
      this.showSound();
    };
    this.showSound();
    this.title();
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
    this.mode = "title";
    this.paused = false;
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
    const saved = store.get<Campaign>(SAVE);
    const best = store.get<number>(BEST);
    const on = saved && saved.night > 0 && saved.night < STRAIT.length;
    this.sheet(
      `<h1>Running Dark</h1><p>You owe ${money(DEBT)} on an old tanker, and have eight nights to earn it by running a blockade.</p>
      <p><b>Plan</b> your route around the satellites and patrols. <b>Watch</b> it play out, with your signal on in the shipping lane and off everywhere else. When you’re spotted, give the order.</p>
      ${on ? `<button class="go" id="cont">Continue, night ${saved.night + 1}</button><button class="alt" id="play"><b>Start again</b>Eight new nights.</button>` : `<button class="go" id="play">Take the job</button>`}
      <p style="font-size:15px">${best ? `Best: ${money(best)}.` : "About forty minutes. Your progress is saved after each night."}</p>`,
      {
        play: () => {
          sound.start();
          this.c = newCampaign();
          store.set(SAVE, null);
          this.cargo();
        },
        cont: () => {
          sound.start();
          this.c = { ...newCampaign(), ...saved };
          this.yard();
        },
      },
    );
  }
  private newTrip(v: Voyage, cargo: CargoId, pay: number): Trip {
    return { v, cargo, pay, used: { radio: false, weather: false }, tank: this.c.tank, mercy: cargo === "medicine", darkFor: 0, cloudsUsed: 0, ghostsUsed: 0, autoOn: false, told: new Set(), slow: null };
  }
  private owed(): string {
    return `<div><div style="display:flex;justify-content:space-between;gap:10px;font-size:15px"><span>${money(this.c.money)} in the bank</span><span>${money(DEBT)} owed after night eight</span></div><div class="owe"><i style="width:${clamp(this.c.money / DEBT, 0, 1) * 100}%"></i></div></div>`;
  }

  private cargo(): void {
    this.mode = "port";
    this.look("port");
    this.say("");
    const night = STRAIT[this.c.night]!;
    const last = this.c.log[this.c.log.length - 1];
    const ids = Object.keys(CARGO) as CargoId[];
    this.sheet(
      `<p>Night ${this.c.night + 1} of ${STRAIT.length}: ${night.title}. ${night.sky}.</p><p class="intro">${BROKER[this.c.night]}</p><h2>What will you carry?</h2>${this.owed()}
      ${ids.map((id) => `<button class="alt" id="cargo-${id}"><b>${CARGO[id].name}, ${money(payFor(this.c, id))}</b>${last?.cargo === id && !last.seized ? "The market’s still full from last night, so it pays less. " : ""}${CARGO[id].note}</button>`).join("")}`,
      Object.fromEntries(ids.map((id) => [`cargo-${id}`, () => {
        sound.start();
        this.plan(id);
      }])),
    );
  }

  private yard(): void {
    this.mode = "port";
    this.look("port");
    this.say("");
    const { learned } = this.c;
    const knows = [learned.ghost && "she checks ghosts", learned.cloud && "her drones see through cloud", learned.exitX !== null && this.c.night > 2 && "she knows where you leave the lane"].filter(Boolean);
    const ids = Object.keys(YARD) as UpgradeId[];
    this.sheet(
      `<h2>The shipyard</h2>${this.owed()}
      ${ids.map((id) => {
        const own = id !== "name" && this.c[id];
        const off = own || this.c.money < YARD[id].cost || (id === "name" && !knows.length);
        return `<button class="alt" id="yard-${id}" ${off ? "disabled" : ""}><b>${YARD[id].name}, ${own ? "fitted" : money(YARD[id].cost)}</b>${YARD[id].up} <i>${YARD[id].down}</i></button>`;
      }).join("")}
      <p>${knows.length ? `What Renn knows: ${knows.join("; ")}.` : "Captain Renn knows nothing about you."}</p><button class="go" id="next">Find a cargo</button>`,
      {
        next: () => this.cargo(),
        ...Object.fromEntries(ids.map((id) => [`yard-${id}`, () => {
          if (!buy(this.c, id)) return;
          sound.chord([330, 440]);
          store.set(SAVE, this.c);
          this.yard();
        }])),
      },
    );
  }

  // ---------- Chart ----------
  plan(cargo: CargoId): void {
    const v = prepare(this.c, cargo);
    this.trip = this.newTrip(v, cargo, payFor(this.c, cargo));
    this.mode = "chart";
    this.look("ch");
    $("sheet").hidden = true;
    this.chart.open(v, firstLine(v), {
      title: `Night ${this.c.night + 1}: draw your route`,
      sea: false,
      teach: this.c.night === 0,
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
  private toSea(): void {
    this.mode = "sea";
    this.look("");
    this.showButtons();
  }
  private redraw(): void {
    const { v } = this.trip;
    this.closeOrders();
    this.mode = "chart";
    this.look("ch");
    this.chart.open(v, redrawn(v, Math.random), {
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
    if (this.mode === "chart") return this.chart.draw(seconds);
    const { trip } = this;
    if (this.mode === "sea" && !this.paused) {
      if (!trip.slow && (this.sayFor -= seconds) <= 0) $("say").hidden = true;
      this.bank += seconds * (trip.slow ? 0.02 : 1);
      while (this.bank >= TICK && this.mode === "sea" && !this.paused) {
        this.bank -= TICK;
        this.step();
      }
    }
    const pick = trip.slow?.orders.find((o) => o.id === trip.slow!.pick) ?? null;
    this.view.draw({ v: trip.v, part: this.mode === "sea" ? clamp(this.bank / TICK, 0, 1) : 1, seconds, scene: this.mode === "title" ? "title" : "sail", order: pick, slow: trip.slow !== null });
    if (this.mode === "sea") this.showButtons();
  }

  /** One tick of the night, and what the crew makes of it. */
  private step(): void {
    const { trip } = this;
    const { v } = trip;
    const me = shipAt(v);
    if (trip.autoOn && inLane(me) && !v.signal && !v.ghost) {
      trip.autoOn = false;
      v.signal = true;
      sound.tone(880, 0.16, "sine", 0.08);
    }
    if (!v.signal && !v.ghost) trip.darkFor += TICK;
    const passes = v.passes;
    const ghost = v.ghost;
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
      if (this.c.night < 2) this.tell("sat", "Satellite coming. Dark ships need to be under a cloud.", 5);
    }
    if (v.signal && Math.floor(t / 2.4) !== Math.floor((t - TICK) / 2.4)) sound.tone(1400, 0.07, "sine", 0.025);
    if (v.signal && !inLane(me) && me.stop === undefined) this.tell("offlane", "You’re broadcasting outside the lane. Turn your signal off.", 5);
    if (me.stop === v.stopsDone && v.signal) this.tell("quiet", "The buyer won’t come near a broadcasting ship. Go dark.", 4);
    if (v.leg === v.route.length - 1 && !v.signal && v.stopsDone === v.night.stops.length) this.tell("portdark", "Belmar won’t open to a ship with no signal. Turn it on.", 6);
    if (this.c.night === 0) {
      if (t > 0.6) this.tell("steer", "The ship follows your line. Tap Orders if you want to change it.", 6);
      if (me.x > 745 && !inRadar(me) && v.stopsDone === 0) this.tell("leave", "You’re clear of port radar. Turn your signal off before you leave the lane.", 7);
    }
    if (this.c.night === 1 && t > 0.6) this.tell("ghost", "New: cast a ghost. Your signal sails on without you, and patrols chase it.", 7);
  }

  /** Returns true when the tick's remaining events no longer matter. */
  private happened(e: SeaEvent): boolean {
    const { trip } = this;
    const { v } = trip;
    switch (e.kind) {
      case "satellite":
        if (e.how === "open") {
          this.view.photo(v.photos);
          sound.noise(0.25, 0.14, 5000);
          this.say("Photographed from orbit. A patrol is coming to look.", 4);
        } else if (e.how === "cloud") {
          trip.cloudsUsed += 1;
          this.say("Nothing but cloud. They missed you.", 2.5);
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
        this.say(more ? `Half sold. Now the ${more.name.toLowerCase()}.` : "Paid. Now get back in the lane, signal on, and into Belmar.", 6);
        return false;
      }
      case "arrived":
        this.morning(false);
        return true;
    }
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
    const best = [...orders].sort((a, b) => risk(a.forecast) - risk(b.forecast))[0]!;
    this.trip.slow = { patrol, orders, pick: patrol !== null && best.forecast.boarded ? "board" : best.id };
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
  private showOrders(): void {
    const slow = this.trip.slow!;
    const { patrol, pick } = slow;
    const order = (Object.keys(ORDERS) as OrderId[]).flatMap((id) => slow.orders.find((o) => o.id === id) ?? []);
    const who = patrol === null ? "Change of plan?" : `${this.trip.v.patrols[patrol]!.renn ? "Renn has seen you" : "A patrol has seen you"}. Orders, captain?`;
    const box = $("orders");
    box.hidden = false;
    box.innerHTML = `<h2>${who}</h2><div class="list">
      ${order.map((o) => `<button id="order-${o.id}" class="${o.forecast.boarded || o.forecast.open ? "bad" : ""} ${pick === o.id ? "sel" : ""}"><b>${ORDERS[o.id]}</b>${this.outcome(o)}</button>`).join("")}
      ${patrol === null ? "" : `<button id="order-board" class="${pick === "board" ? "sel" : ""}"><b>Let them board</b>Talk your way out of it</button>`}</div>
      <div class="row"><button class="alt" id="redraw">Redraw the line</button><button class="go" id="give">${pick === "board" ? "Let them board" : ORDERS[pick]}</button></div>`;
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
    setRoute(trip.v, o.route);
    trip.autoOn = o.id === "lane";
    if (o.id === "cloud") trip.cloudsUsed += 1;
    sound.chord([330, 440], 0.05);
    if (o.id === "ghost") this.ghost();
    else this.say({ cloud: "Hard over. Making for the cloud.", lane: "Back to the lane. Signal on as soon as we’re in it.", still: "Engines stopped. Nobody speaks.", hold: "Steady as she goes." }[o.id], 3);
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
    const cost = Math.round(trip.pay * (trip.cargo === "crates" ? 0.4 : 0.22));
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
      <button class="alt" id="say-radio"><b>“The radio is broken.”</b>${known("radio", "Works if they have no photo.")}</button>
      <button class="alt" id="say-weather"><b>“We went round the weather.”</b>${known("weather", "Works if there’s cloud nearby.")}</button>
      ${trip.tank ? `<button class="alt" id="say-search"><b>“Search the ship.”</b>Your hidden tank will hold. Once a night.</button>` : ""}
      <button class="alt" id="say-pay"><b>Leave ${money(cost)} on the chart table</b>Always works.</button>`,
      {
        "say-radio": excuse("radio", v.photos === 0, "A tap on the radio. It crackles. “Get it fixed.”", "The photograph goes on the table. It’s a good photograph."),
        "say-weather": excuse("weather", cloudy, "A long look up at the cloud. “Fine. Stay in the lane.”", "A long look at the stars. All of them are visible."),
        "say-search": () => {
          trip.tank = false;
          end(true, `Every hatch is opened. ${renn ? "Captain Renn" : "The officer"} knocks on the tank and hears sea water.`);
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
    const { trip, c } = this;
    const { v, cargo } = trip;
    const night = c.night;
    this.mode = "port";
    this.paused = false;
    if (trip.slow) this.closeOrders();
    this.look("port");
    this.say("");
    const done = finishNight(c, { cargo, seized, pay: trip.pay, photos: v.photos, heat: v.heat, cloudsUsed: trip.cloudsUsed, ghostsUsed: trip.ghostsUsed, exitX: v.exitX });
    const log = rennLog(c, night, done, seized);
    const last = c.night >= STRAIT.length;
    store.set(SAVE, last ? null : c);
    if (!seized) sound.chord([523, 659, 784, 1046]);
    this.sheet(
      `<h2>${seized ? "They kept the cargo" : "Docked at Belmar"}</h2>${seized ? "<p>You get the ship back in the morning, and nothing else.</p>" : `<div class="news">${NEWS[cargo][night]}</div>`}
      <div class="sum"><div><b>${money(done.paid)}</b>paid</div><div><b>${v.photos}</b>${v.photos === 1 ? "photo" : "photos"} of you</div><div><b>${money(c.money)}</b>in the bank</div></div>
      ${done.bonus ? `<p>No photos, low heat. The broker added ${money(done.bonus)}.</p>` : done.cut ? `<p>Photos make buyers nervous. They cost you ${money(done.cut)}.</p>` : ""}
      ${log ? `<div class="log"><b>From Captain Renn’s log</b>${log}</div>` : ""}
      <button class="go" id="next">${last ? "Meet the bank" : "To the shipyard"}</button>`,
      { next: () => (last ? this.finish() : this.yard()) },
    );
  }
  private finish(): void {
    this.mode = "over";
    const e = ending(this.c, DEBT);
    const best = store.get<number>(BEST) ?? 0;
    const record = this.c.money > best;
    if (record) store.set(BEST, this.c.money);
    this.sheet(`<h1>${e.title}</h1><p>${e.text}</p><div class="log"><b>From Captain Renn’s log</b>${e.log}</div><p>${record ? "Your best run so far." : `Best run: ${money(best)}.`}</p><button class="go" id="next">Start again</button>`, { next: () => this.title() });
  }

  pause(): void {
    if (!this.free) return;
    this.paused = true;
    this.sheet(`<h2>Paused</h2><p>Engines idle. The satellites wait too.</p><button class="go" id="next">Keep going</button><button class="alt" id="quit"><b>Back to the title</b>You’ll start this night again.</button>`, {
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
