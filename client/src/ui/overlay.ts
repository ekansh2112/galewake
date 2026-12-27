import { beaconCount, passiveBeaconIncome } from "../core/beacons";
import { MODULE_META, type CaptainProfile, type ModuleId } from "../core/types";
import { formatCountdown, seasonFromDate } from "../core/season";
import { type RankTab } from "../core/leaderboard";
import { ranksForTab } from "../net/harbor";
import { platingStats, sunVaneStats, upgradeCost, wingStats } from "../core/upgrades";
import { CARGO_CAPACITY } from "../core/constants";
import { WORLD_RADIUS } from "../core/constants";
import { bus, type DiscoveryPayload, type HudSnapshot, type ScreenName } from "../game/eventBus";

export class Overlay {
  root: HTMLElement;
  profile: CaptainProfile;
  screen: ScreenName = "welcome";
  hud: HudSnapshot | null = null;
  discovery: DiscoveryPayload | null = null;
  rankTab: RankTab = "weekly";
  toastTimer = 0;
  weeklyGold = 0;

  constructor(root: HTMLElement, profile: CaptainProfile | null) {
    this.root = root;
    this.profile = profile ?? {
      handle: "",
      authProvider: "guest",
      bankedGold: 0,
      upgrades: { wing: 1, vane: 1, astrolabe: 1, plating: 1 },
      beacons: {},
      lifetimeBanked: 0,
      voyagesCompleted: 0,
    };
    this.bind();
    this.render();
  }

  setProfile(profile: CaptainProfile): void {
    this.profile = profile;
    this.render();
  }

  bind(): void {
    bus.on("hud", (hud) => {
      this.hud = hud;
      this.paintHud();
      this.paintAtlas();
    });
    bus.on("screen", (screen) => {
      this.screen = screen;
      this.render();
    });
    bus.on("discovery", (payload) => {
      this.discovery = payload;
      this.render();
    });
    bus.on("toast", (message) => this.showToast(message));
    bus.on("profile", (profile) => {
      this.profile = profile;
      if (this.screen === "port" || this.screen === "ranks") this.render();
    });
  }

  render(): void {
    this.root.innerHTML = "";
    if (!this.profile.handle) {
      this.root.append(this.welcome());
      return;
    }
    if (this.screen === "port") this.root.append(this.port());
    if (this.screen === "ranks") this.root.append(this.ranks());
    if (this.screen === "sail" || this.screen === "sunk") this.root.append(this.sailHud());
    if (this.discovery) this.root.append(this.discoveryModal(this.discovery));
    if (this.screen === "sunk") this.root.append(this.sunk());
    const toast = document.createElement("div");
    toast.className = "toast hidden";
    toast.id = "toast";
    this.root.append(toast);
  }

  welcome(): HTMLElement {
    const wrap = el("div", "overlay-screen welcome");
    const card = el("div", "modal");
    card.innerHTML = `
      <div class="ribbon">AHOY, CAPTAIN</div>
      <h2>Galewake</h2>
      <p class="sub">Pick a captain handle and set sail. No account needed.</p>
    `;
    const input = document.createElement("input");
    input.id = "handle-input";
    input.maxLength = 16;
    input.placeholder = "Your captain name";
    input.value = "ekansh";
    const guest = btn("btn btn-coral", "SET SAIL AS GUEST");
    guest.onclick = () => bus.emit("ui:guest", input.value);
    const google = btn("btn google-btn", "Sign in with Google");
    google.onclick = () => bus.emit("ui:google", undefined);
    card.append(input, guest, google);
    wrap.append(card);
    return wrap;
  }

  port(): HTMLElement {
    const wrap = el("div", "overlay-screen port-desktop");
    const hero = el("div", "port-hero");
    const wing = wingStats(this.profile.upgrades.wing);
    const vane = sunVaneStats(this.profile.upgrades.vane);
    const hull = platingStats(this.profile.upgrades.plating);
    hero.innerHTML = `
      <h1>HOME PORT</h1>
      <p>Safe Harbor · Banked Gold never lost</p>
      <div class="pill port-gold"><span class="gold-coin"></span> ${fmt(this.profile.bankedGold)} G</div>
      <div class="harbor-stage">
        <div class="harbor-sky"></div>
        <div class="harbor-cloud c1"></div>
        <div class="harbor-cloud c2"></div>
        <div class="harbor-lighthouse">
          <div class="lamp"></div>
          <div class="tower"></div>
          <div class="stripe"></div>
        </div>
        <div class="harbor-palm p1"></div>
        <div class="harbor-palm p2"></div>
        <div class="harbor-dock"></div>
        <div class="harbor-water"></div>
        <div class="harbor-ring"></div>
        <img class="harbor-boat" src="./assets/albatross.svg" alt="The Albatross" />
        <div class="pill boat-caption">The Albatross · ${beaconCount(this.profile)} Beacons (+${passiveBeaconIncome(this.profile)}G)</div>
      </div>
      <div class="boat-stats-card">
        <h2>BOAT STATS</h2>
        <div class="boat-stats">
          <div><span>Top Speed</span><strong>${wing.cruiseSpeed}</strong></div>
          <div><span>Sun-Vane Sight</span><strong>${vane.mistRadius}</strong></div>
          <div><span>Hull Hearts</span><strong>${hull.maxHull}</strong></div>
          <div><span>Cargo Capacity</span><strong>${CARGO_CAPACITY}</strong></div>
        </div>
      </div>
    `;
    const sheet = el("div", "sheet");
    const linked = this.profile.authProvider === "google" ? "Google Linked ✓" : "Guest Captain";
    sheet.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h2>SHIPYARD MODULES</h2><div class="pill">${linked}</div></div>`;
    (Object.keys(MODULE_META) as ModuleId[]).forEach((id) => {
      sheet.append(this.moduleCard(id));
    });
    const actions = el("div", "port-actions");
    const ranks = btn("btn btn-cream", "🏆 Ranks");
    ranks.onclick = () => bus.emit("ui:openRanks", undefined);
    const sail = btn("btn btn-coral sail", "⛵ SET SAIL!");
    sail.onclick = () => bus.emit("ui:setSail", undefined);
    const google = btn("btn btn-cream", this.profile.authProvider === "google" ? "Google Linked" : "Link Google");
    google.onclick = () => bus.emit("ui:google", undefined);
    actions.append(ranks, google, sail);
    wrap.append(hero, sheet, actions);
    return wrap;
  }

  moduleCard(id: ModuleId): HTMLElement {
    const meta = MODULE_META[id];
    const level = this.profile.upgrades[id];
    const cost = upgradeCost(id, level);
    const card = el("div", "module");
    const icons: Record<ModuleId, string> = {
      wing: "⛵",
      vane: "☀",
      astrolabe: "◎",
      plating: "▣",
    };
    card.innerHTML = `
      <div class="icon">${icons[id]}</div>
      <div>
        <h3>${meta.title} <span class="lv">Lv ${level}</span></h3>
        <p>${meta.blurb}</p>
        <div class="pips">${[1, 2, 3, 4, 5].map((n) => `<span class="pip ${n <= level ? "on" : ""}"></span>`).join("")}</div>
      </div>
    `;
    const buy = btn("btn btn-amber", cost === null ? "MAX" : `◉ ${cost}`);
    buy.disabled = cost === null || this.profile.bankedGold < cost;
    buy.onclick = () => bus.emit("ui:upgrade", id);
    card.append(buy);
    return card;
  }

  sailHud(): HTMLElement {
    const wrap = el("div", "sail-layer");
    wrap.id = "sail-hud";
    wrap.innerHTML = `
      <div class="hud-top">
        <div class="hud-left">
          <div class="pill" id="zone-pill"><span class="live-dot"></span> Sunlit Atolls · 28 live</div>
          <div class="hud-row">
            <div class="pill" id="hearts"></div>
            <div class="pill" id="gold-pill"><span class="gold-coin"></span> <span id="gold-val">0 G</span></div>
            <div class="pill" id="cargo-pill">▣ Cargo 0/5</div>
          </div>
          <div class="pill gust-meter" id="gust-meter"><span>Gust Dash · SPACE</span><span class="gust-track"><span id="gust-fill"></span></span></div>
          <button class="btn btn-cream mute-btn interactive" id="mute-btn">🔊</button>
        </div>
        <div class="atlas-mini interactive" id="atlas-mini">
          <canvas id="atlas-canvas" width="220" height="220"></canvas>
          <div class="cap" id="atlas-cap">SEA MAP · tap for full chart</div>
        </div>
      </div>
      <div class="compass-arrow hidden" id="compass-arrow">⚔️ Fort · 180m</div>
      <div class="damage-vignette hidden" id="damage-vignette"></div>
      <div class="combat-feed hidden" id="combat-feed"></div>
      <div class="outpost-prompt hidden interactive" id="outpost-prompt">
        <button class="btn btn-amber" id="bank-dock">Bank Gold</button>
        <button class="btn btn-emerald" id="repair-dock">Repair 1 ♥ · 50 G</button>
      </div>
      <div class="island-hint hidden" id="island-hint"></div>
      <div class="banner hidden" id="draft-banner"></div>
      <div class="hud-bottom">
        <div class="joystick" id="joystick"><div class="knob" id="knob"></div></div>
        <div class="action-col">
          <div class="action-row">
            <button class="btn btn-cream" id="emote-btn">Ahoy!</button>
            <button class="btn btn-emerald" id="gust-btn">GUST DASH</button>
          </div>
          <button class="btn btn-coral claim-btn" id="claim-btn">GRAB LOOT!</button>
        </div>
      </div>
      <div class="desktop-hints">WASD 360° Sail · SPACE Gust Dash · F / Click Broadside · E Claim · M Full Map</div>
      <div class="desktop-actions">
        <button class="btn btn-cream" id="port-btn">Home Port</button>
        <button class="btn btn-emerald" id="gust-desk">GUST DASH</button>
        <button class="btn btn-coral" id="broadside-btn">BROADSIDE</button>
      </div>
    `;
    wrap.querySelector("#atlas-mini")?.addEventListener("click", () => bus.emit("ui:toggleMap", undefined));
    wrap.querySelector("#emote-btn")?.addEventListener("click", () => bus.emit("ui:emote", "Ahoy!"));
    wrap.querySelector("#gust-btn")?.addEventListener("click", () => bus.emit("ui:gust", undefined));
    wrap.querySelector("#gust-desk")?.addEventListener("click", () => bus.emit("ui:gust", undefined));
    wrap.querySelector("#claim-btn")?.addEventListener("click", () => bus.emit("ui:claim", undefined));
    wrap.querySelector("#broadside-btn")?.addEventListener("click", () => bus.emit("ui:broadside", undefined));
    wrap.querySelector("#port-btn")?.addEventListener("click", () => bus.emit("ui:homePort", undefined));
    wrap.querySelector("#mute-btn")?.addEventListener("click", () => bus.emit("ui:mute", undefined));
    wrap.querySelector("#bank-dock")?.addEventListener("click", () => bus.emit("ui:bankDock", undefined));
    wrap.querySelector("#repair-dock")?.addEventListener("click", () => bus.emit("ui:repairDock", undefined));
    this.bindJoystick(wrap);
    if (this.hud?.mapOpen) wrap.append(this.fullMap());
    return wrap;
  }

  bindJoystick(wrap: HTMLElement): void {
    const stick = wrap.querySelector("#joystick") as HTMLElement | null;
    const knob = wrap.querySelector("#knob") as HTMLElement | null;
    if (!stick || !knob) return;
    const setFrom = (clientX: number, clientY: number) => {
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const max = 36;
      const mag = Math.hypot(dx, dy) || 1;
      if (mag > max) {
        dx = (dx / mag) * max;
        dy = (dy / mag) * max;
      }
      knob.style.left = `${29 + dx}px`;
      knob.style.top = `${29 + dy}px`;
      bus.emit("ui:joystick", { x: dx / max, y: dy / max });
    };
    const reset = () => {
      knob.style.left = "29px";
      knob.style.top = "29px";
      bus.emit("ui:joystick", { x: 0, y: 0 });
    };
    stick.addEventListener("pointerdown", (e) => {
      stick.setPointerCapture(e.pointerId);
      setFrom(e.clientX, e.clientY);
    });
    stick.addEventListener("pointermove", (e) => {
      if (stick.hasPointerCapture(e.pointerId)) setFrom(e.clientX, e.clientY);
    });
    stick.addEventListener("pointerup", reset);
    stick.addEventListener("pointercancel", reset);
  }

  paintHud(): void {
    if (!this.hud || (this.screen !== "sail" && this.screen !== "sunk")) return;
    const zone = document.getElementById("zone-pill");
    const hearts = document.getElementById("hearts");
    const gold = document.getElementById("gold-val");
    const cargo = document.getElementById("cargo-pill");
    const banner = document.getElementById("draft-banner");
    const cap = document.getElementById("atlas-cap");
    const claim = document.getElementById("claim-btn");
    const hint = document.getElementById("island-hint");
    const gustFill = document.getElementById("gust-fill");
    const mute = document.getElementById("mute-btn");
    const compass = document.getElementById("compass-arrow");
    const feed = document.getElementById("combat-feed");
    const vignette = document.getElementById("damage-vignette");
    const outpost = document.getElementById("outpost-prompt");
    if (zone) {
      const label = this.hud.pvp
        ? `GALEWAKE · Zone 4: ${this.hud.zoneName} (PvP) · ${this.hud.liveSailors} live`
        : `${this.hud.zoneName} · ${this.hud.liveSailors} live`;
      zone.innerHTML = `<span class="live-dot"></span> ${label}`;
    }
    if (hearts) {
      hearts.innerHTML = Array.from({ length: this.hud.maxHearts }, (_, i) =>
        `<span class="heart ${i < this.hud!.hearts ? "" : "empty"}">♥</span>`,
      ).join("");
    }
    if (gold) {
      gold.textContent = this.hud.pvp
        ? `${fmt(this.hud.unbankedGold)} G (Unbanked)`
        : `${fmt(this.hud.unbankedGold)} G`;
    }
    if (cargo) cargo.textContent = `▣ Cargo ${this.hud.cargo}/${this.hud.cargoCap}`;
    if (hint) {
      hint.textContent = this.hud.islandHint;
      hint.classList.toggle("hidden", !this.hud.islandHint);
    }
    if (gustFill) gustFill.style.width = `${Math.max(8, Math.min(100, this.hud.gust))}%`;
    if (mute) mute.textContent = this.hud.muted ? "🔇" : "🔊";
    if (compass) {
      compass.textContent = this.hud.compass;
      compass.classList.toggle("hidden", !this.hud.compass);
    }
    if (feed) {
      feed.textContent = this.hud.combatFeed;
      feed.classList.toggle("hidden", !this.hud.combatFeed);
    }
    if (vignette) vignette.classList.toggle("hidden", !this.hud.damageFlash);
    if (outpost) outpost.classList.toggle("hidden", !this.hud.outpostPrompt);
    if (banner) {
      banner.textContent = this.hud.draftLabel;
      banner.classList.toggle("hidden", !this.hud.draftLabel);
    }
    if (cap) cap.textContent = "SEA MAP · tap for full chart";
    if (claim) claim.textContent = this.hud.nearIsland ? "GRAB LOOT!" : this.hud.towing ? "TOWING SALVAGE" : "GRAB LOOT!";
    const existing = document.querySelector(".fullmap");
    if (this.hud.mapOpen && !existing) this.root.append(this.fullMap());
    if (!this.hud.mapOpen && existing) existing.remove();
  }

  paintAtlas(): void {
    const canvas = document.getElementById("atlas-canvas") as HTMLCanvasElement | null;
    const full = document.getElementById("fullmap-canvas") as HTMLCanvasElement | null;
    const data = (window as unknown as { __galewake?: { scene: { game: { registry: { get: (k: string) => unknown } } } } }).__galewake;
    const atlas = data?.scene.game.registry.get("atlas") as AtlasData | undefined;
    if (canvas && atlas) drawAtlas(canvas, atlas, false);
    if (full && atlas) drawAtlas(full, atlas, true);
  }

  fullMap(): HTMLElement {
    const wrap = el("div", "fullmap");
    wrap.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><strong>Sea Map</strong><button class="btn btn-cream" id="close-map">Close</button></div><canvas id="fullmap-canvas" width="900" height="700"></canvas><div class="map-legend">⚓ Home Port · ⚔️ Pirate Fort · 💰 Outpost Dock · ☠️ Raider · 🟢 Live Player</div>`;
    wrap.querySelector("#close-map")?.addEventListener("click", () => bus.emit("ui:toggleMap", undefined));
    return wrap;
  }

  discoveryModal(d: DiscoveryPayload): HTMLElement {
    const wrap = el("div", "modal-wrap");
    const card = el("div", "modal");
    card.innerHTML = `
      <div class="ribbon">${d.firstCharted ? "★ FIRST CHARTED BY YOU! ★" : "CHART BEACON"}</div>
      <h2>${d.name}</h2>
      <div class="sub">${d.zoneName} · Landmark #${String(d.landmarkIndex).padStart(2, "0")} of ${d.landmarkCount}</div>
      <div class="lore">“${d.lore}”</div>
      <div class="reward-row">
        <div class="reward"><div class="k">CHEST HAUL</div><div class="v">+${d.chestGold} G</div></div>
        <div class="reward bonus"><div class="k">BEACON BONUS</div><div class="v">+${d.waypointBonus} G / pass</div></div>
      </div>
      <div class="pill plaque">${d.plaque}</div>
    `;
    const claim = btn("btn btn-coral", "PLANT BEACON & CLAIM");
    claim.onclick = () => bus.emit("ui:claim", undefined);
    const keep = btn("btn btn-cream", "Keep Sailing");
    keep.onclick = () => bus.emit("ui:keepSailing", undefined);
    card.append(claim, keep);
    wrap.append(card);
    return wrap;
  }

  ranks(): HTMLElement {
    const season = seasonFromDate();
    const wrap = el("div", "overlay-screen ranks-screen");
    wrap.innerHTML = `
      <div class="port-hero">
        <h1>GALEWAKE RANKS</h1>
        <p>Voyage #${season.voyageNumber}: ${season.name} · ${formatCountdown(season.endsAt)}</p>
        <div class="pill port-gold">${this.profile.handle}</div>
      </div>
    `;
    const tabs = el("div", "tabs");
    ([["weekly", "Weekly Voyage"], ["charted", "First Charted"], ["alltime", "All-Time"]] as const).forEach(([id, label]) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.className = this.rankTab === id ? "on" : "";
      b.onclick = () => {
        this.rankTab = id;
        this.render();
      };
      tabs.append(b);
    });
    wrap.append(tabs);
    const rows = ranksForTab(this.rankTab, this.profile, this.weeklyGold || this.profile.lifetimeBanked);
    const podium = el("div", "podium");
    const order = [rows[1], rows[0], rows[2]];
    order.forEach((row, idx) => {
      if (!row) return;
      const card = el("div", `card ${idx === 1 ? "first" : ""}`);
      const place = idx === 1 ? "#1 CAPTAIN" : idx === 0 ? "#2" : "#3";
      card.innerHTML = `<div>${place}</div><strong>${row.handle}</strong><div>${fmt(row.gold)} ${this.rankTab === "charted" ? "" : "G"}</div>`;
      podium.append(card);
    });
    wrap.append(podium);
    rows.slice(3, 9).forEach((row, i) => {
      const line = el("div", `card rank-row ${row.you ? "you" : ""}`);
      line.innerHTML = `<div><strong>#${i + 4} ${row.handle}</strong> ${row.you ? '<span class="you-tag">YOU</span>' : ""}<div class="sub" style="text-align:left">${row.note}</div></div><div><span class="gold-coin"></span> ${fmt(row.gold)}</div>`;
      wrap.append(line);
    });
    const you = rows.find((r) => r.you);
    if (you && rows.indexOf(you) >= 9) {
      const line = el("div", "card rank-row you");
      line.innerHTML = `<div><strong>#${rows.indexOf(you) + 1} ${you.handle}</strong> <span class="you-tag">YOU</span></div><div>${fmt(you.gold)}</div>`;
      wrap.append(line);
    }
    const actions = el("div", "port-actions");
    const port = btn("btn btn-cream", "Port");
    port.onclick = () => bus.emit("ui:homePort", undefined);
    const sail = btn("btn btn-coral sail", "⛵ SET SAIL!");
    sail.onclick = () => bus.emit("ui:setSail", undefined);
    actions.append(port, sail);
    wrap.append(actions);
    return wrap;
  }

  sunk(): HTMLElement {
    const wrap = el("div", "modal-wrap");
    const card = el("div", "modal sunk-card");
    card.innerHTML = `<h2>Cutter Down!</h2><p class="sub">Only unbanked Gold from this run was lost. Your banked Gold, fittings, and Chart Beacons are safe in Home Port.</p>`;
    wrap.append(card);
    return wrap;
  }

  showToast(message: string): void {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove("hidden");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.add("hidden"), 2400);
  }
}

interface AtlasData {
  world: {
    islands: { id: string; x: number; y: number; biome: string; zone: number; radius?: number }[];
  };
  player: { x: number; y: number; heading: number };
  forts: { x: number; y: number; captured: boolean; name: string }[];
  docks: { x: number; y: number; name: string }[];
  raiders: { x: number; y: number }[];
  live: { x: number; y: number; handle: string }[];
}

function drawAtlas(canvas: HTMLCanvasElement, data: AtlasData, full: boolean): void {
  const g = canvas.getContext("2d");
  if (!g) return;
  const w = canvas.width;
  const h = canvas.height;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#1ec4d4";
  g.beginPath();
  g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 4, 0, Math.PI * 2);
  g.fill();
  const scale = (Math.min(w, h) / 2 - 10) / WORLD_RADIUS;
  const tx = (x: number) => w / 2 + x * scale;
  const ty = (y: number) => h / 2 + y * scale;
  g.strokeStyle = "rgba(255,246,227,0.35)";
  [1200, 2300, 3500, 5200].forEach((r) => {
    g.beginPath();
    g.arc(w / 2, h / 2, r * scale, 0, Math.PI * 2);
    g.stroke();
  });
  for (const island of data.world.islands) {
    g.fillStyle = island.biome === "glacier_spire" ? "#d7f4fa" : island.biome === "obsidian_caldera" ? "#3a3330" : "#f3e2b8";
    g.beginPath();
    g.ellipse(tx(island.x), ty(island.y), full ? 8 : 5, full ? 6 : 4, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#f2b705";
  g.beginPath();
  g.arc(tx(0), ty(0), full ? 9 : 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#183244";
  g.font = full ? "bold 16px sans-serif" : "bold 11px sans-serif";
  g.fillText("⚓", tx(0) - 8, ty(0) - 10);
  if (full) g.fillText("Home Port", tx(0) + 12, ty(0) - 12);
  for (const fort of data.forts ?? []) {
    g.fillStyle = fort.captured ? "#1fa97c" : "#d63b3b";
    g.beginPath();
    g.arc(tx(fort.x), ty(fort.y), full ? 8 : 5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#183244";
    g.font = full ? "bold 15px sans-serif" : "bold 10px sans-serif";
    g.fillText(fort.captured ? "⚑" : "⚔️", tx(fort.x) - 8, ty(fort.y) - 8);
    if (full) g.fillText(fort.name, tx(fort.x) + 10, ty(fort.y) + 14);
  }
  for (const dock of data.docks ?? []) {
    g.fillStyle = "#f2b705";
    g.fillRect(tx(dock.x) - 5, ty(dock.y) - 5, 10, 10);
    g.fillStyle = "#183244";
    g.font = full ? "bold 15px sans-serif" : "bold 10px sans-serif";
    g.fillText("💰", tx(dock.x) - 8, ty(dock.y) - 8);
    if (full) g.fillText(dock.name, tx(dock.x) + 10, ty(dock.y) - 10);
  }
  for (const raider of data.raiders ?? []) {
    g.fillStyle = "#8b1e2d";
    g.beginPath();
    g.arc(tx(raider.x), ty(raider.y), full ? 6 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (full) {
      g.fillStyle = "#183244";
      g.font = "bold 13px sans-serif";
      g.fillText("☠️", tx(raider.x) - 8, ty(raider.y) - 8);
    }
  }
  for (const live of data.live ?? []) {
    g.fillStyle = "#1fa97c";
    g.beginPath();
    g.arc(tx(live.x), ty(live.y), full ? 6 : 3.5, 0, Math.PI * 2);
    g.fill();
    if (full) {
      g.fillStyle = "#183244";
      g.font = "bold 12px sans-serif";
      g.fillText(`🟢 ${live.handle}`, tx(live.x) + 8, ty(live.y) + 4);
    }
  }
  g.save();
  g.translate(tx(data.player.x), ty(data.player.y));
  g.rotate(data.player.heading);
  g.fillStyle = "#fff6e3";
  g.beginPath();
  g.moveTo(8, 0);
  g.lineTo(-6, 5);
  g.lineTo(-6, -5);
  g.closePath();
  g.fill();
  g.restore();
}

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

function btn(className: string, label: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = className;
  b.textContent = label;
  return b;
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
