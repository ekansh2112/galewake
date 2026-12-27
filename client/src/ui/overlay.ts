import { audio } from "../audio/audio";
import { CONTROLS_PILL_MS } from "../core/constants";
import { onlineLabel, titleLiveLabel } from "../core/presence";
import { inviteUrl, normalizeRoom, randomRoomCode } from "../core/rooms";
import { boatPower, upgradeCost, upgradePreview } from "../core/upgrades";
import { SHIP_CLASSES, SHIP_ORDER, shipClassById, type ShipClassId } from "../core/ships";
import { MODULE_META, UPGRADE_ORDER, type CaptainProfile, type ModuleId, type ScreenId } from "../core/types";
import type { Game, HudState } from "../engine/Game";
import { harbor, seaLink } from "../net/harbor";
import { radarBlipColor, radarHeadingRotation, radarOffset } from "../core/radar";
import { perkById, type PerkId } from "../core/perks";
import { EMOTES } from "../core/emotes";
import { containsRawPerkKey } from "../core/hud";

const CONTROLS_KEY = "galewake.controlsSeen";

export class Overlay {
  root: HTMLElement;
  profile: CaptainProfile;
  game: Game | null = null;
  screen: ScreenId = "title";
  live = 0;
  multiplayerOpen = false;
  controlsOpen = false;
  ranksOpen = false;
  controlsPillUntil = 0;
  roomDraft = seaLink.room;
  googleReady = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
  harborError = "";
  voyageRows: { handle: string; gold: number }[] = [];

  constructor(root: HTMLElement, profile: CaptainProfile | null) {
    this.root = root;
    this.profile = profile ?? {
      handle: "",
      authProvider: "guest",
      bankedGold: 800,
      upgrades: { wing: 1, vane: 1, astrolabe: 1, plating: 1 },
      beacons: {},
      lifetimeBanked: 0,
      voyagesCompleted: 0,
      shipClass: "sloop",
      unlockedShips: ["sloop"],
    };
    this.render();
  }

  setProfile(profile: CaptainProfile): void {
    this.profile = profile;
    if (this.screen === "harbor" || this.screen === "title" || this.screen === "board") this.render();
  }

  setLive(live: number): void {
    this.live = Math.max(0, Math.floor(live || 0));
    const pill = this.root.querySelector("#live-pill");
    if (pill) pill.textContent = titleLiveLabel(this.live);
    const hudLive = this.root.querySelector("#mp-pill");
    if (hudLive) hudLive.textContent = `● ${onlineLabel(this.live)}`;
  }

  setError(message: string): void {
    this.harborError = message;
    this.showToast(message);
  }

  attach(game: Game): void {
    this.game = game;
    game.onHud = (hud) => this.paintHud(hud);
    game.onScreen = (screen) => {
      this.screen = screen;
      if (screen === "sail" && localStorage.getItem(CONTROLS_KEY) !== "1") {
        this.controlsPillUntil = performance.now() + CONTROLS_PILL_MS;
      }
      this.render();
    };
    game.onToast = (message) => this.showToast(message);
  }

  showTitle(): void {
    this.screen = "title";
    this.render();
  }

  render(): void {
    this.root.innerHTML = "";
    if (this.screen === "title") this.root.append(this.title());
    if (this.screen === "board") this.root.append(this.contractBoard());
    if (this.screen === "sail" || this.screen === "paused" || this.screen === "perks" || this.screen === "chain") {
      this.root.append(this.sailHud());
    }
    if (this.screen === "paused") this.root.append(this.pauseOverlay());
    if (this.screen === "perks") this.root.append(this.perkOverlay());
    if (this.screen === "chain") this.root.append(this.chainOverlay());
    if (this.screen === "harbor") this.root.append(this.harbor());
    if (this.screen === "map") this.root.append(this.map());
    if (this.screen === "sunk") this.root.append(this.sunk());
    if (this.screen === "ranks" || this.ranksOpen) this.root.append(this.ranks());
    if (this.multiplayerOpen) this.root.append(this.multiplayerModal());
    if (this.controlsOpen) this.root.append(this.controlsOverlay());
    const toast = document.createElement("div");
    toast.className = "toast hidden";
    toast.id = "toast";
    this.root.append(toast);
    if (this.game) this.paintHud(this.game.getHud());
  }

  paintHud(hud: HudState): void {
    const hearts = this.root.querySelector("#hearts");
    if (hearts) {
      hearts.innerHTML = Array.from({ length: hud.maxHull }, (_, i) =>
        `<span class="${i < hud.hull ? "heart on" : "heart"}">♥</span>`,
      ).join("");
    }
    const shield = this.root.querySelector("#shield-pill");
    if (shield) {
      const secs = Math.ceil(hud.shieldMs / 1000);
      shield.classList.toggle("hidden", hud.shieldMs <= 0);
      shield.textContent = `${secs}s SHIELD`;
    }
    const banked = this.root.querySelector("#banked-gold");
    if (banked) banked.textContent = hud.banked.toLocaleString();
    const unbanked = this.root.querySelector("#unbanked-gold");
    if (unbanked) unbanked.textContent = `+${hud.unbanked}`;
    const objective = this.root.querySelector("#objective");
    if (objective) objective.textContent = hud.objective;
    const dock = this.root.querySelector("#dock-btn");
    if (dock) dock.classList.toggle("hidden", !hud.dockReady || hud.screen !== "sail");
    const dash = this.root.querySelector("#dash-btn") as HTMLElement | null;
    if (dash) dash.style.setProperty("--ready", String(hud.dashRatio));
    const mute = this.root.querySelector("#mute-btn");
    if (mute) mute.textContent = hud.muted ? "🔇" : "🔊";
    const feed = this.root.querySelector("#combat-feed");
    if (feed) {
      feed.textContent = hud.damageText;
      feed.classList.toggle("hidden", !hud.damageText);
    }
    const forts = this.root.querySelector("#forts-pill");
    if (forts) forts.textContent = `🏴 Forts Conquered  ${hud.fortsConquered}`;
    const harborPill = this.root.querySelector("#harbor-pill");
    if (harborPill) harborPill.classList.toggle("hidden", !hud.nearHarbor);
    const time = this.root.querySelector("#time-pill");
    if (time) time.textContent = hud.timeLabel;
    const liveHud = this.root.querySelector("#mp-pill");
    if (liveHud) liveHud.textContent = `● ${onlineLabel(Math.max(this.live, hud.live))}`;
    const beacon = this.root.querySelector("#contract-beacon") as HTMLElement | null;
    if (beacon) {
      const show = Boolean(hud.beacon) && hud.screen === "sail";
      beacon.classList.toggle("hidden", !show);
      if (hud.beacon) {
        beacon.style.left = `${hud.beacon.sx}px`;
        beacon.style.top = `${hud.beacon.sy}px`;
        beacon.style.transform = "translate(-50%, -50%)";
        const arrow = beacon.querySelector("i") as HTMLElement | null;
        if (arrow) arrow.style.transform = `rotate(${hud.beacon.angle}rad)`;
        const label = beacon.querySelector("span");
        if (label) label.textContent = `${hud.beacon.icon} ${hud.beacon.dist}m`;
      }
    }
    const boss = this.root.querySelector("#boss-bar");
    if (boss) {
      boss.classList.toggle("hidden", !hud.boss || hud.screen !== "sail");
      if (hud.boss) {
        const fill = boss.querySelector("i") as HTMLElement | null;
        const name = boss.querySelector("b");
        if (name) name.textContent = hud.boss.name;
        if (fill) fill.style.width = `${Math.max(4, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)}%`;
      }
    }
    const salvage = this.root.querySelector("#salvage-pill");
    if (salvage) {
      salvage.classList.toggle("hidden", !hud.salvageLabel);
      salvage.textContent = hud.salvageLabel;
    }
    const brief = this.root.querySelector("#contract-brief");
    if (brief) {
      brief.classList.toggle("hidden", !hud.briefing);
      brief.textContent = hud.briefing;
    }
    const perks = this.root.querySelector("#perk-row");
    if (perks) {
      perks.innerHTML = hud.perks
        .map((id) => {
          const perk = perkById(id);
          return `<span class="perk-pill">${perk.icon} ${perk.name}</span>`;
        })
        .join("");
      perks.classList.toggle("hidden", hud.perks.length === 0);
    }
    const wind = this.root.querySelector("#wind-pill");
    if (wind) {
      wind.classList.toggle("hidden", !hud.windStream || hud.screen !== "sail");
      wind.textContent = hud.windStream;
    }
    const speech = this.root.querySelector("#speech-layer");
    if (speech) {
      speech.innerHTML = (hud.speech ?? [])
        .map(
          (item) =>
            `<div class="speech-bubble ${item.id === "local" ? "local" : "remote"}" data-speech="${item.id}" style="left:${item.sx}px;top:${item.sy}px">${item.text}</div>`,
        )
        .join("");
    }
    const touch = hud.touchUi;
    const stick = this.root.querySelector("#stick-zone");
    if (stick) stick.classList.toggle("hidden", !touch);
    const actions = this.root.querySelector("#touch-actions");
    if (actions) actions.classList.toggle("hidden", !touch);
    const hotbar = this.root.querySelector("#pc-hotbar");
    if (hotbar) hotbar.classList.toggle("hidden", touch);
    const mobileMap = this.root.querySelector("#touch-actions .map-btn") as HTMLElement | null;
    const hotMap = this.root.querySelector("#pc-hotbar .hot-key:last-child") as HTMLElement | null;
    if (mobileMap && hotMap) {
      if (touch) {
        mobileMap.id = "map-btn";
        hotMap.id = "hotbar-map";
      } else {
        mobileMap.id = "map-btn-touch";
        hotMap.id = "map-btn";
      }
    }
    const combo = this.root.querySelector("#combo-badge");
    if (combo) {
      combo.classList.toggle("hidden", hud.streak < 2 || hud.screen !== "sail");
      combo.textContent = hud.comboLabel || "";
      combo.classList.toggle("fever", hud.streakMult >= 4);
    }
    const gale = this.root.querySelector("#gale-meter") as HTMLElement | null;
    if (gale) {
      gale.style.setProperty("--charge", String(Math.max(0, Math.min(1, hud.galeCharge / 100))));
      gale.classList.toggle("ready", hud.galeReady);
    }
    const dashHot = this.root.querySelector("#hotbar-dash") as HTMLElement | null;
    if (dashHot) dashHot.style.setProperty("--ready", String(hud.dashRatio));
    const burstHot = this.root.querySelector("#hotbar-burst") as HTMLElement | null;
    if (burstHot) burstHot.style.setProperty("--charge", String(Math.max(0, Math.min(1, hud.galeCharge / 100))));
    const burstBtn = this.root.querySelector("#burst-btn") as HTMLElement | null;
    if (burstBtn) burstBtn.style.setProperty("--charge", String(Math.max(0, Math.min(1, hud.galeCharge / 100))));
    const region = this.root.querySelector("#region-toast");
    if (region) {
      region.textContent = hud.regionToast;
      region.classList.toggle("hidden", !hud.regionToast || Boolean(hud.briefing));
    }
    const conquer = this.root.querySelector("#conquer-banner");
    if (conquer) {
      conquer.textContent = hud.conquerToast;
      conquer.classList.toggle("hidden", !hud.conquerToast);
    }
    const pill = this.root.querySelector("#controls-pill");
    if (pill) {
      const show = performance.now() < this.controlsPillUntil && hud.screen === "sail";
      pill.classList.toggle("hidden", !show);
    }
    const orient = this.root.querySelector("#orient-prompt");
    if (orient) {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 700;
      orient.classList.toggle("hidden", !portrait || hud.screen !== "sail");
    }
    const fsBtn = this.root.querySelector("#fs-btn");
    if (fsBtn) {
      const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
      fsBtn.classList.toggle("hidden", !mobile);
    }
    this.paintFloaters(hud);
    this.drawRadar(hud);
    if (containsRawPerkKey(this.root.innerHTML)) {
      this.root.querySelectorAll("[data-perk]").forEach((node) => node.removeAttribute("data-perk"));
    }
  }

  private title(): HTMLElement {
    const wrap = el("div", "screen title-screen");
    wrap.id = "title-screen";
    const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 900;
    wrap.innerHTML = `
      <div class="title-sky">
        <div class="sun"></div>
        <div class="cloud c1"></div>
        <div class="cloud c2"></div>
      </div>
      <div class="title-sea"></div>
      <div class="emblem">✦</div>
      <h1>GALEWAKE</h1>
      <div class="subtitle">CURSED ARCHIPELAGO · BOUNTY RUNS</div>
      <div class="live-pill" id="live-pill">${titleLiveLabel(this.live)}</div>
      <button class="play-now" id="play-now">PLAY NOW  ▶</button>
      <div class="auth-row">
        <button class="google-btn ${this.googleReady ? "" : "muted"}" id="google-btn"><span>G</span> ${
          this.googleReady ? "Continue with Google" : "Google sign-in unavailable"
        }</button>
        <button class="guest-btn" id="guest-btn">Play as Guest</button>
      </div>
      <button class="mp-btn" id="mp-open">🌐 MULTIPLAYER</button>
      <button class="mp-btn" id="ranks-open">🏆 VOYAGE BOARD</button>
      <div class="howto">
        <div class="howto-title">HOW TO PLAY · 3 SECONDS</div>
        <div class="howto-row desktop-howto ${mobile ? "hidden" : ""}">
          <div class="howto-card"><div class="howto-icon">⌨️</div><b>Steer</b><span>WASD / Arrows</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card gold"><div class="howto-icon">🎯</div><b>Aim & Fire</b><span>Mouse + Click / Space</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card"><div class="howto-icon">💨</div><b>Dash / Burst</b><span>Shift Dash · Q Gale Burst · E Dock</span></div>
        </div>
        <div class="howto-row mobile-howto ${mobile ? "" : "hidden"}">
          <div class="howto-card"><div class="howto-icon">🕹️</div><b>Steer</b><span>Left Thumbstick</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card gold"><div class="howto-icon">💣</div><b>Aim & Fire</b><span>FIRE</span></div>
          <div class="howto-arrow">›</div>
          <div class="howto-card"><div class="howto-icon">💨</div><b>Dash / Burst</b><span>DASH · BURST · DOCK</span></div>
        </div>
      </div>
    `;
    wrap.querySelector("#play-now")?.addEventListener("click", () => this.emitPlay("guest"));
    wrap.querySelector("#guest-btn")?.addEventListener("click", () => this.emitPlay("guest"));
    wrap.querySelector("#google-btn")?.addEventListener("click", () => {
      if (!this.googleReady) {
        this.showToast("Google sign-in is not configured. Playing as guest.");
        this.emitPlay("guest");
        return;
      }
      this.emitPlay("google");
    });
    wrap.querySelector("#mp-open")?.addEventListener("click", () => this.openMultiplayer());
    wrap.querySelector("#ranks-open")?.addEventListener("click", () => {
      this.ranksOpen = true;
      this.render();
    });
    return wrap;
  }

  private contractBoard(): HTMLElement {
    const wrap = el("div", "screen harbor-screen");
    wrap.id = "contract-board";
    const contracts = this.game?.getHud().contracts ?? [];
    wrap.innerHTML = `
      <div class="harbor-hero">
        <div class="safe-badge">● HARBOR BOARD · PICK A CONTRACT</div>
        <div class="pill gold harbor-gold">🪙 ${this.profile.bankedGold.toLocaleString()} g</div>
      </div>
      <div class="contract-grid" id="contract-grid"></div>
    `;
    const grid = wrap.querySelector("#contract-grid")!;
    for (const contract of contracts) {
      const card = el("button", "contract-card");
      card.id = `contract-${contract.kind}`;
      card.innerHTML = `<b>${contract.icon} ${contract.title}</b>
        <span class="brief-line"><strong>Objective</strong> ${contract.objective}</span>
        <span class="brief-line"><strong>How to win</strong> ${contract.howTo}</span>
        <span class="brief-line"><strong>Reward</strong> ${contract.reward} g · ${contract.regionName}</span>
        <em>${contract.targetName}</em>`;
      card.addEventListener("click", () => this.game?.chooseContract(contract.id));
      grid.append(card);
    }
    return wrap;
  }

  private sailHud(): HTMLElement {
    const wrap = el("div", "hud");
    wrap.id = "sail-hud";
    wrap.innerHTML = `
      <div class="hud-top">
        <div class="pill hearts" id="hearts"></div>
        <div class="pill shield hidden" id="shield-pill">3s SHIELD</div>
        <div class="pill objective" id="objective">⚓ Contract</div>
        <div class="hud-tools">
          <button class="icon-btn" id="controls-btn" title="Controls">?</button>
          <button class="mp-pill" id="mp-pill">● ${onlineLabel(this.live)}</button>
          <button class="icon-btn" id="mute-btn">🔊</button>
          <button class="icon-btn" id="pause-btn">❚❚</button>
          <button class="fs-btn" id="fs-btn" title="Enter Fullscreen">⛶</button>
        </div>
        <canvas id="radar" width="92" height="92"></canvas>
      </div>
      <div class="hud-left-stack">
        <div class="gold-row">
          <div class="pill gold"><span>🏦 BANKED (Safe)</span> <b id="banked-gold">0</b></div>
          <div class="pill gold dim"><span>💰 CARRIED (At Risk)</span> <b id="unbanked-gold">+0</b></div>
        </div>
        <div class="pill harbor-pill hidden" id="harbor-pill">⚓ SAFE HARBOR</div>
        <div class="pill forts-pill" id="forts-pill">🏴 Forts Conquered  0</div>
        <div class="pill time-pill" id="time-pill">Sunlit Day · 1.0× gold</div>
        <div class="perk-row hidden" id="perk-row"></div>
        <div class="pill wind-pill hidden" id="wind-pill">⛵ WIND STREAM +55%</div>
        <div class="pill combo-badge hidden" id="combo-badge">×1</div>
        <div class="gale-meter" id="gale-meter"><i></i><span>GALE</span></div>
      </div>
      <div class="combat-feed hidden" id="combat-feed"></div>
      <div class="region-toast hidden" id="region-toast"></div>
      <div class="conquer-banner hidden" id="conquer-banner"></div>
      <div class="contract-brief hidden" id="contract-brief"></div>
      <div class="boss-bar hidden" id="boss-bar"><b>Boss</b><div class="boss-track"><i></i></div></div>
      <div class="pill salvage-pill hidden" id="salvage-pill">Relics 0/3</div>
      <div class="contract-beacon hidden" id="contract-beacon"><i>➤</i><span>0m</span></div>
      <div class="floaters" id="floaters"></div>
      <div class="speech-layer" id="speech-layer"></div>
      <div class="orient-prompt hidden" id="orient-prompt">Rotate to landscape for full controls</div>
      <div class="controls-pill hidden" id="controls-pill">
        <span>Steer · Aim & Fire · Dash / Dock</span>
        <button id="controls-dismiss">✕</button>
      </div>
      <div class="stick-zone floating" id="stick-zone"><div class="stick" id="stick"><div class="knob" id="knob"></div></div></div>
      <div class="actions" id="touch-actions">
        <button class="map-btn" id="map-btn">MAP</button>
        <button class="burst-btn" id="burst-btn">BURST</button>
        <button class="dash-btn" id="dash-btn">DASH</button>
        <button class="fire-btn" id="fire-btn">FIRE</button>
      </div>
      <div class="pc-hotbar hidden" id="pc-hotbar">
        <button class="hot-key" id="hotbar-fire"><kbd>LMB/Space</kbd> Broadside</button>
        <button class="hot-key dash-sweep" id="hotbar-dash"><kbd>Shift</kbd> Dash</button>
        <button class="hot-key gale-sweep" id="hotbar-burst"><kbd>Q</kbd> Gale Burst</button>
        <button class="hot-key" id="hotbar-dock"><kbd>E</kbd> Dock</button>
        <button class="hot-key" id="hotbar-map"><kbd>M</kbd> Sea Chart</button>
      </div>
      <div class="emote-bar" id="emote-bar">
        ${EMOTES.map((emote) => `<button class="emote-btn" data-emote="${emote.text}" id="emote-${emote.id}"><kbd>${emote.key}</kbd> ${emote.label}</button>`).join("")}
      </div>
      <button class="emote-toggle" id="emote-toggle">💬</button>
      <button class="dock-btn hidden" id="dock-btn">⚓ DOCK / EXTRACT <small>TAP</small></button>
    `;
    wrap.querySelector("#mute-btn")?.addEventListener("click", () => {
      audio.play("click");
      audio.toggleMute();
    });
    wrap.querySelector("#pause-btn")?.addEventListener("click", () => this.game?.togglePause());
    this.bindAction(wrap.querySelector("#dash-btn"), () => this.game?.dash());
    this.bindAction(wrap.querySelector("#fire-btn"), () => this.game?.fire());
    this.bindAction(wrap.querySelector("#map-btn"), () => this.game?.toggleMap());
    this.bindAction(wrap.querySelector("#burst-btn"), () => this.game?.galeBurst());
    this.bindAction(wrap.querySelector("#dock-btn"), () => this.game?.dock());
    wrap.querySelector("#hotbar-fire")?.addEventListener("click", () => this.game?.fire());
    wrap.querySelector("#hotbar-dash")?.addEventListener("click", () => this.game?.dash());
    wrap.querySelector("#hotbar-burst")?.addEventListener("click", () => this.game?.galeBurst());
    wrap.querySelector("#hotbar-dock")?.addEventListener("click", () => this.game?.dock());
    wrap.querySelector("#hotbar-map")?.addEventListener("click", () => this.game?.toggleMap());
    wrap.querySelector("#fs-btn")?.addEventListener("click", () => this.toggleFullscreen());
    wrap.querySelector("#controls-btn")?.addEventListener("click", () => {
      this.controlsOpen = !this.controlsOpen;
      this.render();
    });
    wrap.querySelector("#mp-pill")?.addEventListener("click", () => this.openMultiplayer());
    wrap.querySelectorAll(".emote-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.game?.emote((btn as HTMLElement).dataset.emote || "Ahoy!"));
    });
    wrap.querySelector("#emote-toggle")?.addEventListener("click", () => {
      wrap.querySelector("#emote-bar")?.classList.toggle("open");
    });
    wrap.querySelector("#controls-dismiss")?.addEventListener("click", () => {
      this.controlsPillUntil = 0;
      localStorage.setItem(CONTROLS_KEY, "1");
      this.root.querySelector("#controls-pill")?.classList.add("hidden");
    });
    this.bindStick(wrap);
    return wrap;
  }

  private pauseOverlay(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "pause-overlay";
    wrap.innerHTML = `
      <div class="mp-card">
        <h2>Paused</h2>
        <button class="sail-out" id="resume-btn">Resume</button>
        <button class="visit-yard" id="pause-controls">Controls</button>
        <button class="visit-yard" id="pause-harbor">Return to Harbor</button>
      </div>
    `;
    wrap.querySelector("#resume-btn")?.addEventListener("click", () => this.game?.resume());
    wrap.querySelector("#pause-controls")?.addEventListener("click", () => {
      this.controlsOpen = true;
      this.render();
    });
    wrap.querySelector("#pause-harbor")?.addEventListener("click", () => this.game?.returnToHarbor());
    return wrap;
  }

  private chainOverlay(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "chain-choice";
    const hud = this.game?.getHud();
    const nextMult = (hud?.chainIndex ?? 0) >= 1 ? "2.0" : "1.5";
    wrap.innerHTML = `
      <div class="chain-card">
        <h2>Contract complete</h2>
        <p>Keep your perks, combo, and multiplier — or lock gold in safely.</p>
        <button class="push-deeper" id="push-deeper">🔥 PUSH DEEPER (${nextMult}× Gold — Next Contract)</button>
        <button class="sail-bank" id="sail-bank">⚓ SAIL TO BANK (Safe Route)</button>
      </div>
    `;
    wrap.querySelector("#push-deeper")?.addEventListener("click", () => this.game?.pushDeeper());
    wrap.querySelector("#sail-bank")?.addEventListener("click", () => this.game?.sailToBank());
    return wrap;
  }

  private perkOverlay(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "perk-draft";
    const cards = this.game?.getHud().perkDraft ?? [];
    wrap.innerHTML = `<div class="perk-draft-card"><h2>Choose 1 of 3 Run Perks</h2><div class="perk-grid" id="perk-grid"></div></div>`;
    const grid = wrap.querySelector("#perk-grid")!;
    for (const perk of cards) {
      const btn = el("button", "perk-card");
      btn.dataset.perkTitle = perk.name;
      btn.innerHTML = `<b>${perk.icon} ${perk.name}</b><span>${perk.blurb}</span>`;
      btn.addEventListener("click", () => this.game?.pickPerk(perk.id as PerkId));
      grid.append(btn);
    }
    return wrap;
  }

  private harbor(): HTMLElement {
    const wrap = el("div", "screen harbor-screen");
    wrap.id = "harbor-sheet";
    const power = boatPower(this.profile.upgrades);
    wrap.innerHTML = `
      <div class="harbor-hero">
        <div class="safe-badge">● SAFE HARBOR · INVULNERABLE</div>
        <div class="pill gold harbor-gold">🪙 ${this.profile.bankedGold.toLocaleString()} g</div>
        <div class="ship-card">
          <b>${shipClassById(this.profile.shipClass).name.toUpperCase()} · POWER ${power}</b>
          <span>Dock or extract at a buoy · Leaving grants 3s shield</span>
          ${this.harborError ? `<span class="gold-help">${this.harborError}</span>` : ""}
        </div>
      </div>
      <div class="yard-head"><span>SHIP CLASSES</span><em>Unlock with banked gold</em></div>
      <div class="ship-class-grid" id="ship-class-grid"></div>
      <div class="cargo-banner">
        <div>
          <small>CARGO HOLD · AT RISK AT SEA</small>
          <b>+${this.game?.run.unbankedGold ?? 0} Carried Gold</b>
        </div>
        <button id="bank-all">BANK ALL</button>
      </div>
      <div class="yard-head"><span>SHIPYARD UPGRADES</span><em>Before → After</em></div>
      <div class="upgrade-grid" id="upgrade-grid"></div>
      <div class="contract-grid compact" id="harbor-contracts"></div>
      <button class="pvp-toggle ${this.game?.getHud().pvp ? "pvp-on" : ""}" id="harbor-pvp-toggle">${
        this.game?.getHud().pvp ? "⚔ OPEN PVP" : "🤝 FRIENDLY / CO-OP"
      }</button>
      <div class="pill forts-chart" id="harbor-forts">🏴 Forts Conquered  ${this.game?.getHud().fortsConquered ?? 0}</div>
      <button class="sail-out" id="sail-out">⚓ SAIL OUT<br><small>World progress stays · 3s Spawn Shield</small></button>
    `;
    const classGrid = wrap.querySelector("#ship-class-grid")!;
    for (const id of SHIP_ORDER) classGrid.append(this.shipClassCard(id));
    const grid = wrap.querySelector("#upgrade-grid")!;
    for (const module of UPGRADE_ORDER) grid.append(this.upgradeCard(module));
    const board = wrap.querySelector("#harbor-contracts")!;
    for (const contract of this.game?.getHud().contracts ?? []) {
      const card = el("button", "contract-card");
      card.innerHTML = `<b>${contract.icon} ${contract.title}</b>
        <span class="brief-line"><strong>Objective</strong> ${contract.objective}</span>
        <span class="brief-line"><strong>How to win</strong> ${contract.howTo}</span>
        <span class="brief-line"><strong>Reward</strong> ${contract.reward} g</span>`;
      card.addEventListener("click", () => this.game?.chooseContract(contract.id));
      board.append(card);
    }
    wrap.querySelector("#bank-all")?.addEventListener("click", () => {
      audio.play("click");
      this.game?.bankAll();
      this.profile = this.game?.profile ?? this.profile;
      this.render();
    });
    wrap.querySelector("#sail-out")?.addEventListener("click", () => {
      audio.play("click");
      this.game?.sailOut();
    });
    wrap.querySelector("#harbor-pvp-toggle")?.addEventListener("click", () => {
      const next = !(this.game?.getHud().pvp ?? false);
      this.game?.setPvp(next);
      this.render();
    });
    return wrap;
  }

  private shipClassCard(id: ShipClassId): HTMLElement {
    const ship = SHIP_CLASSES[id];
    const unlocked = (this.profile.unlockedShips ?? ["sloop"]).includes(id);
    const selected = (this.profile.shipClass ?? "sloop") === id;
    const locked = !unlocked && this.profile.bankedGold < ship.cost;
    const card = el("div", `ship-class-card ${selected ? "selected" : ""}`);
    card.dataset.ship = id;
    card.innerHTML = `
      <div class="upgrade-title">${ship.name} <span>${selected ? "SAILING" : unlocked ? "OWNED" : `${ship.cost} g`}</span></div>
      <div class="upgrade-stats">${ship.blurb}</div>
      <button class="${locked ? "locked" : ""}">${
        selected ? "SELECTED" : unlocked ? "SAIL THIS SHIP" : locked ? `LOCKED · ${ship.cost} g` : `UNLOCK · ${ship.cost} g`
      }</button>
    `;
    card.querySelector("button")?.addEventListener("click", () => {
      if (selected || locked) return;
      audio.play("click");
      window.dispatchEvent(new CustomEvent("galewake:ship", { detail: id }));
    });
    return card;
  }

  private upgradeCard(module: ModuleId): HTMLElement {
    const level = this.profile.upgrades[module];
    const cost = upgradeCost(module, level);
    const preview = upgradePreview(module, level);
    const meta = MODULE_META[module];
    const locked = cost !== null && this.profile.bankedGold < cost;
    const maxed = cost === null;
    const card = el("div", "upgrade-card");
    const next = Math.min(5, level + 1);
    card.innerHTML = `
      <div class="upgrade-title">${meta.icon} ${meta.title} <span>LV ${level}→${next}</span></div>
      <div class="upgrade-stats">${preview.fromLabel} → <b>${preview.toLabel}</b></div>
      <button class="${locked || maxed ? "locked" : ""}">${maxed ? "MAXED" : locked ? `LOCKED · ${cost} g` : `UPGRADE · ${cost} g`}</button>
    `;
    card.querySelector("button")?.addEventListener("click", () => {
      if (maxed || locked) return;
      audio.play("click");
      window.dispatchEvent(new CustomEvent("galewake:upgrade", { detail: module }));
    });
    return card;
  }

  private map(): HTMLElement {
    const wrap = el("div", "screen map-screen");
    wrap.id = "sea-chart";
    wrap.innerHTML = `
      <div class="map-head">
        <div>
          <h2>CURSED ARCHIPELAGO</h2>
          <p>Five handcrafted seas · Extraction buoys bank gold</p>
        </div>
        <button class="icon-btn" id="map-close">✕</button>
      </div>
      <div class="chart" id="chart">
        <canvas id="chart-canvas"></canvas>
      </div>
      <div class="map-legend">
        <span><i class="you"></i> You</span>
        <span><i class="harbor"></i> Safe Harbor</span>
        <span><i class="fort"></i> Fort</span>
        <span><i class="conquered"></i> Conquered</span>
      </div>
      <div class="waypoint-card" id="waypoint-card"></div>
    `;
    wrap.querySelector("#map-close")?.addEventListener("click", () => this.game?.toggleMap());
    requestAnimationFrame(() => this.drawChart());
    return wrap;
  }

  private sunk(): HTMLElement {
    const wrap = el("div", "screen sunk-screen");
    wrap.id = "sunk-sheet";
    const hud = this.game?.getHud();
    wrap.innerHTML = `
      <div class="sunk-hero"></div>
      <div class="sunk-card">
        <h2>SHIP SUNK</h2>
        <p>BACK AT SAFE HARBOR</p>
        <div class="sunk-split">
          <div class="safe"><b>BANKED GOLD SAFE</b><strong>🪙 ${this.profile.bankedGold.toLocaleString()} g (100% kept)</strong></div>
          <div class="lost"><b>CARRIED GOLD LOST</b><strong>🪙 -${hud?.sunkLost ?? 0} g (dropped at sea)</strong></div>
        </div>
        <button class="sail-again" id="sail-again">⚓ SAIL AGAIN (3s SHIELD)</button>
        <button class="visit-yard" id="visit-yard">UPGRADE AT SHIPYARD</button>
      </div>
    `;
    wrap.querySelector("#sail-again")?.addEventListener("click", () => this.game?.sailAgain());
    wrap.querySelector("#visit-yard")?.addEventListener("click", () => this.game?.visitShipyard());
    return wrap;
  }

  private ranks(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "ranks-modal";
    const rows = this.voyageRows;
    wrap.innerHTML = `
      <div class="mp-card">
        <div class="mp-head"><h2>Voyage Leaderboard</h2><button class="icon-btn" id="ranks-close">✕</button></div>
        <p>Real banked voyages only. Empty until captains bank gold.</p>
        <div id="voyage-rows">${
          rows.length
            ? rows.map((row) => `<div class="sailor-row">${row.handle} · ${row.gold} g</div>`).join("")
            : `<div class="sailor-row">No banked voyages yet.</div>`
        }</div>
        <label><input type="checkbox" id="ghost-toggle" ${this.game?.showGhosts ? "checked" : ""}/> Show ghost trails</label>
      </div>
    `;
    wrap.querySelector("#ranks-close")?.addEventListener("click", () => {
      this.ranksOpen = false;
      if (this.screen === "ranks") this.game?.showTitle();
      else this.render();
    });
    wrap.querySelector("#ghost-toggle")?.addEventListener("change", (event) => {
      if (this.game) this.game.showGhosts = (event.target as HTMLInputElement).checked;
    });
    return wrap;
  }

  private multiplayerModal(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "mp-modal";
    const others = seaLink.sailors.filter((s) => !s.id.endsWith(`:${seaLink.session}`));
    const empty = others.length === 0;
    wrap.innerHTML = `
      <div class="mp-card">
        <div class="mp-head">
          <h2>🌐 MULTIPLAYER</h2>
          <button class="icon-btn" id="mp-close">✕</button>
        </div>
        <div class="mp-status" id="mp-status">${seaLink.statusLabel()} · ${onlineLabel(Math.max(this.live, seaLink.live))}</div>
        <label>Room / Sea Code</label>
        <div class="mp-room-row">
          <input id="room-input" maxlength="6" value="${seaLink.room}" />
          <button id="room-join">JOIN</button>
          <button id="room-create">CREATE</button>
        </div>
        <button class="copy-invite" id="copy-invite">Copy Invite Link</button>
        <button class="pvp-toggle ${this.game?.getHud().pvp ? "pvp-on" : ""}" id="pvp-toggle">${
          this.game?.getHud().pvp ? "⚔ OPEN PVP" : "🤝 FRIENDLY / CO-OP"
        }</button>
        <div class="mp-sailors">
          <b>Online Sailors</b>
          <div class="sailor-row you">${this.profile.handle ? `${this.profile.handle} · You` : "You"}</div>
          ${others.map((s) => `<div class="sailor-row">${s.handle}</div>`).join("")}
          ${empty ? `<div class="sailor-row empty-sea">Only you in this sea — share your invite link to sail with friends.</div>` : ""}
        </div>
      </div>
    `;
    wrap.querySelector("#mp-close")?.addEventListener("click", () => {
      this.multiplayerOpen = false;
      this.render();
    });
    wrap.querySelector("#room-join")?.addEventListener("click", () => {
      const input = wrap.querySelector("#room-input") as HTMLInputElement;
      const room = normalizeRoom(input.value);
      seaLink.setRoom(room);
      this.roomDraft = room;
      this.showToast(`Joined sea ${room}`);
      this.render();
    });
    wrap.querySelector("#room-create")?.addEventListener("click", () => {
      const room = randomRoomCode();
      seaLink.setRoom(room);
      this.roomDraft = room;
      this.showToast(`Created sea ${room}`);
      this.render();
    });
    wrap.querySelector("#pvp-toggle")?.addEventListener("click", () => {
      const next = !(this.game?.getHud().pvp ?? false);
      this.game?.setPvp(next);
      this.render();
    });
    wrap.querySelector("#copy-invite")?.addEventListener("click", async () => {
      const url = inviteUrl(seaLink.room, window.location.href);
      try {
        await navigator.clipboard.writeText(url);
        this.showToast("Invite link copied");
      } catch {
        this.showToast(url);
      }
    });
    return wrap;
  }

  private controlsOverlay(): HTMLElement {
    const wrap = el("div", "modal-layer");
    wrap.id = "controls-overlay";
    wrap.innerHTML = `
      <div class="mp-card">
        <div class="mp-head"><h2>? Controls</h2><button class="icon-btn" id="controls-close">✕</button></div>
        <div class="controls-grid">
          <div><b>Steer</b><span>WASD / Thumbstick</span></div>
          <div><b>Aim & Fire</b><span>Mouse + Click / FIRE</span></div>
          <div><b>Pause</b><span>Esc or Pause</span></div>
        </div>
      </div>
    `;
    wrap.querySelector("#controls-close")?.addEventListener("click", () => {
      this.controlsOpen = false;
      this.render();
    });
    return wrap;
  }

  openMultiplayer(): void {
    this.multiplayerOpen = true;
    this.render();
  }

  private bindAction(node: Element | null, action: () => void): void {
    if (!node) return;
    const fire = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      action();
    };
    node.addEventListener("pointerdown", fire);
  }

  private toggleFullscreen(): void {
    const root = document.documentElement;
    if (!document.fullscreenElement) void root.requestFullscreen?.().catch(() => undefined);
    else void document.exitFullscreen?.().catch(() => undefined);
  }

  private bindStick(wrap: HTMLElement): void {
    const zone = wrap.querySelector("#stick-zone") as HTMLElement | null;
    const knob = wrap.querySelector("#knob") as HTMLElement | null;
    const stick = wrap.querySelector("#stick") as HTMLElement | null;
    if (!zone || !knob || !stick) return;
    let origin = { x: 0, y: 0 };
    let stickPointerId: number | null = null;
    const set = (event: PointerEvent, active: boolean) => {
      let dx = event.clientX - origin.x;
      let dy = event.clientY - origin.y;
      const max = 46;
      const mag = Math.hypot(dx, dy) || 1;
      if (mag > max) {
        dx = (dx / mag) * max;
        dy = (dy / mag) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.game?.setStick(dx / max, dy / max, active);
    };
    zone.addEventListener("pointerdown", (event) => {
      if (stickPointerId !== null) return;
      event.preventDefault();
      this.game?.setPointerMode(event.pointerType === "touch");
      stickPointerId = event.pointerId;
      zone.setPointerCapture(event.pointerId);
      origin = { x: event.clientX, y: event.clientY };
      stick.style.left = `${event.clientX - zone.getBoundingClientRect().left - 64}px`;
      stick.style.top = `${event.clientY - zone.getBoundingClientRect().top - 64}px`;
      set(event, true);
    });
    zone.addEventListener("pointermove", (event) => {
      if (stickPointerId !== event.pointerId) return;
      set(event, true);
    });
    const end = (event: PointerEvent) => {
      if (stickPointerId !== event.pointerId) return;
      stickPointerId = null;
      knob.style.transform = "translate(0,0)";
      this.game?.setStick(0, 0, false);
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
  }

  private drawRadar(hud: HudState): void {
    const canvas = this.root.querySelector("#radar") as HTMLCanvasElement | null;
    if (!canvas) return;
    canvas.dataset.heading = String(hud.heading);
    canvas.dataset.rotation = String(radarHeadingRotation(hud.heading));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 92, 92);
    ctx.fillStyle = "rgba(15,23,42,0.72)";
    ctx.beginPath();
    ctx.arc(46, 46, 44, 0, Math.PI * 2);
    ctx.fill();
    for (const blip of hud.radar) {
      const offset = radarOffset({ x: hud.x, y: hud.y }, blip, 0.12);
      if (Math.hypot(offset.x, offset.y) > 38) continue;
      ctx.fillStyle = blip.kind === "waypoint" ? "#fde68a" : radarBlipColor(blip.kind);
      ctx.beginPath();
      ctx.arc(46 + offset.x, 46 + offset.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(46, 46);
    ctx.rotate(radarHeadingRotation(hud.heading));
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawChart(): void {
    const canvas = this.root.querySelector("#chart-canvas") as HTMLCanvasElement | null;
    const hud = this.game?.getHud();
    if (!canvas || !hud) return;
    const parent = canvas.parentElement!;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b3a4d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width, canvas.height) / 2400;
    const cx = hud.mapCenter.x;
    const cy = hud.mapCenter.y;
    const plot = (x: number, y: number) => ({
      x: canvas.width / 2 + (x - cx) * scale,
      y: canvas.height / 2 + (y - cy) * scale,
    });
    const harbor = plot(0, 0);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(harbor.x, harbor.y, 8, 0, Math.PI * 2);
    ctx.fill();
    for (const mark of hud.chart.landmarks) {
      const p = plot(mark.x, mark.y);
      ctx.fillStyle = mark.kind === "buoy" ? "#f5b73b" : "#67e8f9";
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    let selected = hud.chart.forts[0];
    for (const fort of hud.chart.forts) {
      const p = plot(fort.x, fort.y);
      ctx.fillStyle = fort.captured ? "#2dd4bf" : "#ef4444";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.font = "12px Outfit, sans-serif";
      ctx.fillText(`${fort.name} · ${fort.vaultGold}g`, p.x + 10, p.y);
      if (!selected || Math.hypot(fort.x - hud.x, fort.y - hud.y) < Math.hypot(selected.x - hud.x, selected.y - hud.y)) {
        selected = fort;
      }
    }
    const you = plot(hud.x, hud.y);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(you.x, you.y - 8);
    ctx.lineTo(you.x + 6, you.y + 6);
    ctx.lineTo(you.x - 6, you.y + 6);
    ctx.fill();
    canvas.onclick = (event) => {
      const rect = canvas.getBoundingClientRect();
      const x = cx + (event.clientX - rect.left - canvas.width / 2) / scale;
      const y = cy + (event.clientY - rect.top - canvas.height / 2) / scale;
      const fort = hud.chart.forts.find((item) => Math.hypot(item.x - x, item.y - y) < 40);
      const mark = hud.chart.landmarks.find((item) => Math.hypot(item.x - x, item.y - y) < 40);
      if (fort) this.game?.setWaypoint(fort.x, fort.y, fort.name);
      else if (mark) this.game?.setWaypoint(mark.x, mark.y, mark.name);
    };
    if (selected) {
      const card = this.root.querySelector("#waypoint-card");
      const dist = Math.round(Math.hypot(selected.x - hud.x, selected.y - hud.y));
      if (card) {
        card.innerHTML = `
          <div>
            <b>${selected.name}</b>
            <span>${dist}m · ${selected.captured ? "Conquered" : "Raid"} · ${selected.vaultGold} g</span>
          </div>
          <em>${selected.vaultGold} g</em>
          <button id="set-waypoint">SET WAYPOINT</button>
          <button id="recenter">RECENTER</button>
        `;
        card.querySelector("#set-waypoint")?.addEventListener("click", () => {
          this.game?.setWaypoint(selected!.x, selected!.y, selected!.name);
        });
        card.querySelector("#recenter")?.addEventListener("click", () => {
          this.game?.recenterMap();
          this.drawChart();
        });
      }
    }
  }

  private paintFloaters(hud: HudState): void {
    const layer = this.root.querySelector("#floaters");
    if (!layer) return;
    layer.innerHTML = hud.floaters
      .map((item) => `<div class="floater" style="left:${item.sx}px;top:${item.sy}px;color:${item.color}">${item.text}</div>`)
      .join("");
  }

  showToast(message: string): void {
    const toast = this.root.querySelector("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove("hidden");
    window.setTimeout(() => toast.classList.add("hidden"), 2400);
  }

  private emitPlay(kind: "guest" | "google"): void {
    audio.unlock();
    audio.play("click");
    window.dispatchEvent(new CustomEvent("galewake:play", { detail: kind }));
  }
}

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

void harbor;
