import { dayNightAt, playtimeForPhase, type DayNight } from "./dayNight";
import type {
  BossId,
  EchoArtId,
  GameEventHandler,
  GameEventName,
  GameEventPayloads,
  HeatLevel,
  IslandId,
  IslandProgress,
  SaveState,
  UpgradeId,
  Vec2,
  VoyageMode,
} from "./types";
import {
  HOME_ISLAND_ID,
  SAVE_SCHEMA_VERSION,
  STARTING_GOLD,
  STARTING_HEARTS,
} from "./types";
import { FogOfWar } from "./fogOfWar";
import {
  BOSSES,
  dockableIslandAt,
  getBoss,
  getIsland,
  ISLANDS,
} from "./worldData";
import {
  claimTarget,
  collectRumor,
  createEmptyRumorProgress,
  readWindglass,
} from "./windglass";
import {
  applyChoice,
  HEAT_INCIDENT_MS,
  type HeatPhase,
  decayHeatOverTime,
  heatBribeCost,
  heatPhase,
  evaluateEnding,
  heatModifiers,
} from "./heatAndChoices";
import {
  BOUNTY_FOR,
  type BountyTier,
  addBounty,
  arrivalHeat,
  bountyAfterLyingLow,
  bountyTier,
  heatCoolMultiplier,
} from "./bounty";
import {
  activateEchoArt,
  addCharge,
  canActivate,
  createEmptyEchoLoadout,
  ECHO_ARTS,
  echoArtForBoss,
  equipEchoArt,
  tickCooldowns,
  unlockEchoArt,
  unequipSocket,
} from "./echoArts";
import {
  createStartingUpgrades,
  deriveStats,
  purchaseUpgrade,
} from "./upgrades";
import {
  applyBossDamage,
  applyIFrames,
  createBossRuntime,
  createRng,
  phaseIndexForHp,
  playerAttackDamage,
  salvageAfterDefeat,
} from "./combatMath";
import { SaveStore, summarizeSave } from "./saveStore";

type HandlerMap = {
  [K in GameEventName]?: Set<GameEventHandler<K>>;
};

export class GameSession {
  private state: SaveState;
  private fog: FogOfWar;
  private rng: () => number;
  private readonly listeners: HandlerMap = {};
  private nowMs = 0;
  private heatQuietMs = 0;
  private heatSeen = false;
  private heatSeenLastTick = false;
  private lastAssaultAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly store: SaveStore,
    seed = 1,
  ) {
    this.rng = createRng(seed);
    this.fog = new FogOfWar();
    this.state = createNewSave(this.fog);
    this.heatQuietMs = 0;
    this.heatSeen = false;
  }

  get snapshot(): SaveState {
    return structuredClone(this.state);
  }

  get now(): number {
    return this.nowMs;
  }

  /** Light and dark on the sea and islands follow play time. */
  dayNight(): DayNight {
    return dayNightAt(this.state.playtimeMs);
  }

  /** Debug and tests: jump the clock forward to a point in the day. */
  setDayPhase(phase: number): void {
    this.state.playtimeMs = playtimeForPhase(this.state.playtimeMs, phase);
  }

  tick(dtMs: number): void {
    this.nowMs += dtMs;
    this.state.playtimeMs += dtMs;
    this.state.echo = tickCooldowns(this.state.echo, dtMs);
    const decayed = decayHeatOverTime(
      this.state.heat,
      this.heatQuietMs,
      dtMs,
      this.heatSeen,
      heatCoolMultiplier(this.bountyTier()),
    );
    this.heatQuietMs = decayed.quietMs;
    if (decayed.heat !== this.state.heat) {
      this.state.heat = decayed.heat;
      this.emit("heat:changed", { heat: this.state.heat });
    }
    this.heatSeenLastTick = this.heatSeen;
    this.heatSeen = false;
  }

  noteHeatSight(seen: boolean): void {
    if (seen) this.heatSeen = true;
  }

  /** Where the wanted level stands: in pursuit, searching, cooling, or locked at Heat 3. */
  heatPhase(): HeatPhase {
    return heatPhase(this.state.heat, this.heatQuietMs, this.heatSeenLastTick);
  }

  /**
   * A crime the Armada saw. Unseen crimes cost nothing. An assault (hitting marines or
   * ships) raises Heat once per fight; each major crime (sinking a ship, looting under
   * a marine's nose) raises it again.
   */
  reportCrime(kind: "assault" | "major", witnessed: boolean): boolean {
    if (!witnessed) return false;
    this.heatSeen = true;
    this.heatQuietMs = 0;
    if (kind === "assault") {
      const sameFight = this.nowMs - this.lastAssaultAt < HEAT_INCIDENT_MS;
      this.lastAssaultAt = this.nowMs;
      if (sameFight) return false;
    }
    this.addBounty(BOUNTY_FOR[kind]);
    const before = this.state.heat;
    this.raiseHeat(1);
    return this.state.heat !== before;
  }

  /** Found a Wake Sigil on this island. Returns false if it was already found. */
  collectSigil(islandId: IslandId, source: IslandProgress["sigils"][number]): boolean {
    const progress = this.mutableProgress(islandId);
    if (progress.sigils.includes(source)) return false;
    progress.sigils.push(source);
    return true;
  }

  markDenCleared(islandId: IslandId): void {
    this.mutableProgress(islandId).denCleared = true;
  }

  /** The garrison lieutenant's strongbox key: pickpocketed or taken in a fight. */
  takeStrongboxKey(islandId: IslandId): boolean {
    const progress = this.mutableProgress(islandId);
    if (progress.keyTaken) return false;
    progress.keyTaken = true;
    return true;
  }

  markFavourItemFound(islandId: IslandId): void {
    this.mutableProgress(islandId).itemFound = true;
  }

  /** Hand the favour item back: the NPC gives their Wake Sigil and a little gold. */
  completeFavour(islandId: IslandId): boolean {
    const progress = this.mutableProgress(islandId);
    if (!progress.itemFound || progress.favourDone) return false;
    progress.favourDone = true;
    this.addGold(20 + getIsland(islandId).tier * 10);
    this.collectSigil(islandId, "favour");
    return true;
  }

  private mutableProgress(islandId: IslandId): IslandProgress {
    this.state.islands ??= {};
    const progress = (this.state.islands[islandId] ??= { sigils: [], itemFound: false, favourDone: false });
    return progress;
  }

  /** Pay a dock clerk to lose one level of Heat. */
  payOffHeat(): boolean {
    const cost = heatBribeCost(this.state.heat);
    if (this.state.heat <= 0 || this.state.gold < cost) return false;
    this.state.gold -= cost;
    this.raiseHeat(-1);
    this.heatQuietMs = 0;
    return true;
  }

  /** Docking at a claimed island lets the captain lie low: one level of Heat falls away. */
  layLow(): boolean {
    const bounty = this.bounty;
    if (bounty > 0) this.state.bounty = bountyAfterLyingLow(bounty);
    if (this.state.heat <= 0) return bounty > 0;
    this.raiseHeat(-1);
    this.heatQuietMs = 0;
    return true;
  }

  get bounty(): number {
    return this.state.bounty ?? 0;
  }

  bountyTier(): BountyTier {
    return bountyTier(this.bounty);
  }

  addBounty(amount: number): void {
    this.state.bounty = addBounty(this.bounty, amount);
  }

  /** A marine knocked out or an Armada ship sunk: the price on the captain's head goes up. */
  noteArmadaLoss(kind: "marineDown" | "shipSunk"): void {
    this.addBounty(BOUNTY_FOR[kind]);
  }

  /** Pay gold toward the bounty at a claimed dock's notice board. Returns gold paid. */
  payBounty(): number {
    const pay = Math.min(this.state.gold, this.bounty);
    if (pay <= 0) return 0;
    this.state.gold -= pay;
    this.state.bounty = this.bounty - pay;
    return pay;
  }

  /**
   * Stepping ashore at an unclaimed island with a high bounty: wanted posters have put the
   * garrison on alert, so Heat starts at least this high. Returns true if Heat went up.
   */
  arriveAtIsland(islandId: IslandId): boolean {
    const floor = arrivalHeat(this.bountyTier(), this.state.claimedIslandIds.includes(islandId));
    if (this.state.heat >= floor) return false;
    this.state.heat = floor as HeatLevel;
    this.heatQuietMs = 0;
    this.emit("heat:changed", { heat: this.state.heat });
    return true;
  }

  addGold(amount: number): void {
    this.state.gold = Math.max(0, this.state.gold + amount);
  }

  /** The island a night bottle's treasure map points to, if the captain holds one. */
  get treasure(): { islandId: IslandId; seed: number } | null {
    return this.state.treasure ?? null;
  }

  /** Read a treasure map from a night bottle: the X lies on one of the islands. */
  takeTreasureMap(): IslandId {
    const pool = ISLANDS.map((island) => island.id);
    const islandId = pool[Math.floor(this.rng() * pool.length)] ?? "lantern-quay";
    this.state.treasure = { islandId, seed: Math.floor(this.rng() * 1_000_000) };
    return islandId;
  }

  /** Debug and tests: a treasure map to a chosen island. */
  grantTreasureMap(islandId?: IslandId): void {
    if (!islandId) {
      this.takeTreasureMap();
      return;
    }
    this.state.treasure = { islandId, seed: Math.floor(this.rng() * 1_000_000) };
  }

  /** Dig at the X: gold grows with the island's tier and with each treasure dug before. */
  digTreasure(islandId: IslandId): number {
    if (this.state.treasure?.islandId !== islandId) return 0;
    const dug = this.state.treasuresDug ?? 0;
    const gold = 80 + getIsland(islandId).tier * 30 + Math.min(dug, 5) * 15;
    this.state.treasure = null;
    this.state.treasuresDug = dug + 1;
    this.addGold(gold);
    this.healHearts(2);
    return gold;
  }

  raiseHeat(delta = 1): void {
    const previousHeat = this.state.heat;
    this.state.heat = Math.max(0, Math.min(3, this.state.heat + delta)) as HeatLevel;
    if (previousHeat !== this.state.heat) {
      this.emit("heat:changed", { heat: this.state.heat });
    }
  }

  setHeat(heat: number): void {
    this.state.heat = Math.max(0, Math.min(3, Math.round(heat))) as HeatLevel;
  }

  setBossHp(bossId: BossId, hp: number): void {
    const runtime = this.state.bosses[bossId];
    const nextHp = Math.max(0, Math.min(runtime.maxHp, hp));
    this.state.bosses[bossId] = {
      ...runtime,
      hp: nextHp,
      phaseIndex: nextHp <= 0 ? runtime.phaseIndex : phaseIndexForHp(getBoss(bossId), nextHp),
      defeated: nextHp <= 0,
    };
    if (nextHp <= 0 && !runtime.defeated) {
      this.onBossDefeated(bossId);
    }
  }

  healHearts(amount: number): void {
    this.state.player.hearts = Math.min(
      this.state.player.maxHearts,
      this.state.player.hearts + amount,
    );
  }

  healFull(): void {
    this.state.player.hearts = this.state.player.maxHearts;
    this.state.player.invulnerableUntil = 0;
  }

  collectRumorSafe(rumorId: string): boolean {
    if (this.state.rumors.collectedIds.includes(rumorId)) {
      return false;
    }
    this.collectRumorBottleOrWhisper(rumorId);
    return true;
  }

  get saveStore(): SaveStore {
    return this.store;
  }

  setPlayerPose(position: Vec2, heading: number): void {
    this.moveShip(position, heading, 0);
  }

  grantInvulnerability(durationMs: number): void {
    this.state.player.invulnerableUntil = applyIFrames(this.nowMs, durationMs);
  }

  /** Like grantInvulnerability, but never shortens a longer window already running. */
  extendInvulnerability(durationMs: number): void {
    this.state.player.invulnerableUntil = Math.max(this.state.player.invulnerableUntil, applyIFrames(this.nowMs, durationMs));
  }

  clearInvulnerability(): void {
    this.state.player.invulnerableUntil = 0;
  }

  canFireEcho(artId: EchoArtId): boolean {
    return canActivate(this.state.echo, artId);
  }

  tryFireEchoArt(artId: EchoArtId) {
    try {
      return this.fireEchoArt(artId);
    } catch {
      return null;
    }
  }

  unlockEcho(artId: EchoArtId): void {
    this.state.echo = unlockEchoArt(this.state.echo, artId);
    if (this.state.echo.sockets.includes(artId)) return;
    if (this.state.echo.sockets[0] === null) {
      this.socketEchoArt(artId, 0);
    } else if (this.state.echo.sockets[1] === null) {
      this.socketEchoArt(artId, 1);
    }
  }

  fillEchoCharge(artId: EchoArtId): void {
    if (!this.state.echo.unlocked.includes(artId)) return;
    this.state.echo = {
      ...this.state.echo,
      charge: { ...this.state.echo.charge, [artId]: ECHO_ARTS[artId].maxCharge },
    };
  }

  swapEchoSockets(): void {
    const [a, b] = this.state.echo.sockets;
    this.state.echo = {
      ...this.state.echo,
      sockets: [b, a],
    };
    this.emit("echo:equipped", { sockets: this.state.echo.sockets });
  }

  strikeBossDamage(bossId: BossId, damage: number) {
    const boss = getBoss(bossId);
    const runtime = this.state.bosses[bossId];
    this.chargeEquippedArts();
    const applied = applyBossDamage(boss, runtime, damage);
    this.state.bosses[bossId] = applied.runtime;
    this.emit("combat:hit", { damage, crit: false });
    if (applied.phaseChanged) {
      this.emit("boss:phase", { bossId, phaseIndex: applied.runtime.phaseIndex });
    }
    if (applied.defeated && !runtime.defeated) {
      this.onBossDefeated(bossId);
    }
    return applied;
  }

  undockToSea(position: Vec2, heading: number): void {
    this.state.player.mode = "sea";
    this.state.player.dockedIslandId = null;
    this.setPlayerPose(position, heading);
  }

  get fogOfWar(): FogOfWar {
    return this.fog;
  }

  on<K extends GameEventName>(event: K, handler: GameEventHandler<K>): () => void {
    const set = (this.listeners[event] ?? new Set()) as Set<GameEventHandler<K>>;
    set.add(handler);
    this.listeners[event] = set as HandlerMap[K];
    return () => set.delete(handler);
  }

  private emit<K extends GameEventName>(event: K, payload: GameEventPayloads[K]): void {
    const set = this.listeners[event] as Set<GameEventHandler<K>> | undefined;
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }

  startNewVoyage(now = Date.now()): SaveState {
    this.fog = new FogOfWar();
    this.state = createNewSave(this.fog, now);
    this.lastAssaultAt = Number.NEGATIVE_INFINITY;
    this.heatQuietMs = 0;
    this.heatSeen = false;
    this.revealAroundShip();
    this.emit("voyage:started", { voyageId: this.state.voyageId });
    return this.snapshot;
  }

  async continueVoyage(): Promise<SaveState> {
    const loaded = await this.store.load();
    if (!loaded) {
      throw new Error("No voyage to continue");
    }
    this.state = loaded;
    this.fog = FogOfWar.deserialize(loaded.fog);
    this.emit("voyage:continued", { voyageId: loaded.voyageId });
    return this.snapshot;
  }

  async resetVoyage(): Promise<void> {
    await this.store.reset();
    this.startNewVoyage();
    this.emit("voyage:reset", { voyageId: this.state.voyageId });
  }

  async autosave(): Promise<SaveState> {
    this.state = {
      ...this.state,
      fog: this.fog.serialize(),
      updatedAt: Date.now(),
    };
    const saved = await this.store.save(this.state);
    // Play goes on while the write is in flight: keep what changed meanwhile, take only the stamps.
    this.state = { ...this.state, version: saved.version, updatedAt: saved.updatedAt };
    this.emit("save:written", { updatedAt: this.state.updatedAt });
    return this.snapshot;
  }

  continueSummary() {
    return summarizeSave({ ...this.state, fog: this.fog.serialize() });
  }

  setMode(mode: VoyageMode): void {
    this.state.player.mode = mode;
  }

  moveShip(position: Vec2, heading: number, _dtMs: number): void {
    // The scene calls tick(dt) each frame; advancing the clock here too ran
    // i-frames and Echo cooldowns at double speed at sea.
    this.state.player.position = {
      x: clamp(position.x, 0, 6400),
      y: clamp(position.y, 0, 6400),
    };
    this.state.player.heading = heading;
    this.revealAroundShip();
    this.tryDiscoverIslands();
    const dock = dockableIslandAt(position.x, position.y);
    this.state.player.dockedIslandId = dock?.id ?? null;
  }

  revealAroundShip(): number {
    const stats = deriveStats(this.state.upgrades);
    const revealed = this.fog.revealRadius(
      this.state.player.position,
      stats.visionRadius,
    );
    this.state.fog = this.fog.serialize();
    if (revealed > 0) {
      this.emit("fog:revealed", {
        explorationPercent: this.fog.explorationPercent(),
      });
    }
    return revealed;
  }

  tryDiscoverIslands(): IslandId[] {
    const discovered = this.fog.discoveredIslandIds();
    const newly: IslandId[] = [];
    for (const islandId of discovered) {
      if (!this.state.discoveredIslandIds.includes(islandId)) {
        this.state.discoveredIslandIds.push(islandId);
        newly.push(islandId);
        this.emit("island:discovered", { islandId });
      }
    }
    return newly;
  }

  collectRumorBottleOrWhisper(rumorId: string): void {
    this.state.rumors = collectRumor(this.state.rumors, rumorId);
    this.emit("rumor:collected", { rumorId });
  }

  claimWorldTarget(targetId: string): void {
    this.state.rumors = claimTarget(this.state.rumors, targetId);
  }

  resolveChoice(choiceId: string, optionId: string): void {
    const result = applyChoice({
      heat: this.state.heat,
      gold: this.state.gold,
      choices: this.state.choices,
      choiceId,
      optionId,
      nowMs: this.nowMs,
    });
    const previousHeat = this.state.heat;
    this.state.heat = result.heat;
    this.state.gold = result.gold;
    this.state.choices = result.choices;
    this.emit("choice:applied", {
      choiceId,
      optionId,
      heat: this.state.heat,
    });
    if (previousHeat !== this.state.heat) {
      this.emit("heat:changed", { heat: this.state.heat });
    }
  }

  buyUpgrade(upgradeId: UpgradeId): void {
    const result = purchaseUpgrade({
      upgrades: this.state.upgrades,
      upgradeId,
      gold: this.state.gold,
      heat: this.state.heat,
    });
    this.state.upgrades = result.upgrades;
    this.state.gold = result.gold;
    const stats = deriveStats(this.state.upgrades);
    this.state.player.maxHearts = stats.maxHearts;
    this.state.player.hearts = Math.min(this.state.player.hearts + 1, stats.maxHearts);
    this.emit("upgrade:purchased", { upgradeId, level: result.level });
  }

  socketEchoArt(artId: EchoArtId, socketIndex: 0 | 1): void {
    this.state.echo = equipEchoArt(this.state.echo, artId, socketIndex);
    this.emit("echo:equipped", { sockets: this.state.echo.sockets });
  }

  clearEchoSocket(socketIndex: 0 | 1): void {
    this.state.echo = unequipSocket(this.state.echo, socketIndex);
    this.emit("echo:equipped", { sockets: this.state.echo.sockets });
  }

  chargeEquippedArts(): void {
    for (const artId of this.state.echo.sockets) {
      if (artId) {
        this.state.echo = addCharge(this.state.echo, artId);
      }
    }
  }

  fireEchoArt(artId: EchoArtId) {
    const stance = this.state.player.mode === "sea" ? "sea" : "foot";
    const result = activateEchoArt(this.state.echo, artId, stance);
    this.state.echo = result.loadout;
    return result.effect;
  }

  strikeBoss(bossId: BossId) {
    const boss = getBoss(bossId);
    const runtime = this.state.bosses[bossId];
    const stats = deriveStats(this.state.upgrades);
    const hit = playerAttackDamage(stats, this.rng, this.nowMs);
    if (!hit.applied) {
      return { hit, runtime, phaseChanged: false, defeated: runtime.defeated };
    }
    this.emit("combat:hit", { damage: hit.damage, crit: hit.crit });
    this.chargeEquippedArts();
    const applied = applyBossDamage(boss, runtime, hit.damage);
    this.state.bosses[bossId] = applied.runtime;
    if (applied.phaseChanged) {
      this.emit("boss:phase", { bossId, phaseIndex: applied.runtime.phaseIndex });
    }
    if (applied.defeated && !runtime.defeated) {
      this.onBossDefeated(bossId);
    }
    return { hit, ...applied };
  }

  forceShipwreck(): void {
    this.state.player.invulnerableUntil = 0;
    this.state.player.hearts = 0;
    this.salvage();
  }

  damagePlayer(amount: number, defeat: "salvage" | "down" = "salvage"): boolean {
    if (this.nowMs < this.state.player.invulnerableUntil) {
      return false;
    }
    this.state.player.hearts = Math.max(0, this.state.player.hearts - amount);
    this.state.player.invulnerableUntil = applyIFrames(this.nowMs);
    if (this.state.player.hearts <= 0 && defeat === "salvage") {
      this.salvage();
    }
    return true;
  }

  /**
   * A lost boss fight starts over: the boss gets back up at full strength and phase 1.
   * (Retrying used to keep the boss's damage, so each death chipped it further down.)
   */
  resetBossFight(bossId: BossId): void {
    const runtime = this.state.bosses[bossId];
    if (runtime.defeated) return;
    this.state.bosses[bossId] = createBossRuntime(getBoss(bossId));
  }

  retryAfterDefeat(): void {
    this.state.player.hearts = this.state.player.maxHearts;
    this.state.player.invulnerableUntil = applyIFrames(this.nowMs, 1400);
  }

  salvage() {
    const stats = deriveStats(this.state.upgrades);
    const result = salvageAfterDefeat({
      position: this.state.player.position,
      claimedDockIds: this.state.claimedDockIds,
      gold: this.state.gold,
      heat: this.state.heat,
      maxHearts: stats.maxHearts,
    });
    this.state.gold = result.goldAfter;
    this.state.player.hearts = result.heartsRestored;
    this.state.player.maxHearts = stats.maxHearts;
    this.state.player.position = result.position;
    this.state.player.dockedIslandId = result.dockId;
    this.state.player.invulnerableUntil = applyIFrames(this.nowMs, 1500);
    this.revealAroundShip();
    this.emit("player:salvaged", result);
    return result;
  }

  windglass(timeMs = this.nowMs) {
    return readWindglass(this.state.player.position, this.state.rumors, timeMs);
  }

  heatState() {
    return heatModifiers(this.state.heat);
  }

  derivedStats() {
    return deriveStats(this.state.upgrades);
  }

  resolveEndingIfReady() {
    const ending = evaluateEnding({
      admiralDefeated: this.state.admiralDefeated,
      heat: this.state.heat,
      choices: this.state.choices,
    });
    if (ending && this.state.ending !== ending) {
      this.state.ending = ending;
      this.emit("ending:resolved", { ending });
    }
    return ending;
  }

  private onBossDefeated(bossId: BossId): void {
    const boss = getBoss(bossId);
    this.state.gold += boss.rewards.gold;
    if (boss.rewards.claimsDock) {
      this.claimIsland(boss.islandId);
    }
    const art = boss.rewards.echoArtId ?? echoArtForBoss(bossId);
    if (art) {
      this.unlockEcho(art);
      this.emit("echo:unlocked", { artId: art });
    }
    if (boss.rewards.rumorId) {
      try {
        this.collectRumorBottleOrWhisper(boss.rewards.rumorId);
      } catch {
        // Reward rumor may already be collected.
      }
    }
    const island = getIsland(boss.islandId);
    for (const target of island.targets) {
      if (target.kind === "danger") {
        this.claimWorldTarget(target.id);
      }
    }
    if (bossId === "admiral-veyra") {
      this.state.admiralDefeated = true;
      this.resolveEndingIfReady();
    }
    this.emit("boss:defeated", { bossId });
  }

  private claimIsland(islandId: IslandId): void {
    if (!this.state.claimedIslandIds.includes(islandId)) {
      this.state.claimedIslandIds.push(islandId);
    }
    if (!this.state.claimedDockIds.includes(islandId)) {
      this.state.claimedDockIds.push(islandId);
    }
    if (!this.state.discoveredIslandIds.includes(islandId)) {
      this.state.discoveredIslandIds.push(islandId);
    }
    this.emit("island:claimed", { islandId });
  }
}

export function createNewSave(fog: FogOfWar, now = Date.now()): SaveState {
  const home = getIsland(HOME_ISLAND_ID);
  fog.revealRadius(home.position, 220);
  const bosses = {} as SaveState["bosses"];
  for (const boss of BOSSES) {
    bosses[boss.id] = createBossRuntime(boss);
  }
  const save: SaveState = {
    version: SAVE_SCHEMA_VERSION,
    voyageId: `voyage-${now.toString(36)}`,
    createdAt: now,
    updatedAt: now,
    playtimeMs: 0,
    gold: STARTING_GOLD,
    heat: 0 as HeatLevel,
    player: {
      position: { ...home.position },
      heading: 0,
      mode: "sea",
      hearts: STARTING_HEARTS,
      maxHearts: STARTING_HEARTS,
      invulnerableUntil: 0,
      dockedIslandId: HOME_ISLAND_ID,
    },
    upgrades: createStartingUpgrades(),
    echo: createEmptyEchoLoadout(),
    choices: [],
    rumors: createEmptyRumorProgress(),
    discoveredIslandIds: [HOME_ISLAND_ID],
    claimedIslandIds: [HOME_ISLAND_ID],
    claimedDockIds: [HOME_ISLAND_ID],
    bosses,
    fog: fog.serialize(),
    ending: null,
    admiralDefeated: false,
  };
  return save;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export { ISLANDS };
