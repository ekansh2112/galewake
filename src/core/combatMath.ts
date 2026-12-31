import type {
  BossDef,
  BossRuntime,
  DamageRequest,
  DamageResult,
  DerivedStats,
  HeatLevel,
  IslandId,
  KnockbackResult,
  SalvageResult,
  Vec2,
} from "./types";
import { heatModifiers } from "./heatAndChoices";
import { distance, dockPoint, getIsland, ISLANDS } from "./worldData";

export const BASE_IFRAMES_MS = 700;
export const CRIT_MULTIPLIER = 1.75;
export const BASE_CRIT_CHANCE = 0.08;

/** Mulberry32 — deterministic RNG for combat rolls. */
export function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeDamage(request: DamageRequest): DamageResult {
  if (request.nowMs < request.invulnerableUntil) {
    return { applied: false, damage: 0, crit: false, reason: "iframe" };
  }
  const mitigated = Math.max(1, request.attackerDamage - request.defenderArmor);
  const crit = request.rng() < request.critChance;
  const damage = Math.round(mitigated * (crit ? request.critMultiplier : 1));
  return { applied: true, damage, crit, reason: "hit" };
}

export function playerAttackDamage(
  stats: DerivedStats,
  rng: () => number,
  nowMs: number,
  invulnerableUntil = 0,
): DamageResult {
  return computeDamage({
    attackerDamage: stats.cutlassDamage,
    defenderArmor: 0,
    critChance: BASE_CRIT_CHANCE,
    critMultiplier: CRIT_MULTIPLIER,
    nowMs,
    invulnerableUntil,
    rng,
  });
}

export function applyIFrames(nowMs: number, durationMs = BASE_IFRAMES_MS): number {
  return nowMs + durationMs;
}

export function slashHitsTarget(
  attacker: Vec2,
  facing: Vec2,
  target: Vec2,
  range: number,
): boolean {
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const dist = Math.hypot(dx, dy);
  if (dist > range) return false;
  if (dist < 10) return true;
  const mag = Math.hypot(facing.x, facing.y) || 1;
  const dot = (dx / dist) * (facing.x / mag) + (dy / dist) * (facing.y / mag);
  return dot > -0.15;
}

export function computeKnockback(
  from: Vec2,
  to: Vec2,
  force: number,
): KnockbackResult {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const mag = Math.hypot(dx, dy) || 1;
  return {
    vx: (dx / mag) * force,
    vy: (dy / mag) * force,
  };
}

export function createBossRuntime(boss: BossDef): BossRuntime {
  return {
    bossId: boss.id,
    hp: boss.maxHp,
    maxHp: boss.maxHp,
    phaseIndex: 0,
    defeated: false,
  };
}

export function phaseIndexForHp(boss: BossDef, hp: number): number {
  const ratio = Math.max(0, hp) / boss.maxHp;
  let phase = 0;
  for (const entry of boss.phases) {
    if (ratio <= entry.hpThreshold) {
      phase = entry.index;
    }
  }
  return phase;
}

export function applyBossDamage(
  boss: BossDef,
  runtime: BossRuntime,
  damage: number,
): { runtime: BossRuntime; phaseChanged: boolean; defeated: boolean } {
  if (runtime.defeated) {
    return { runtime, phaseChanged: false, defeated: true };
  }
  const hp = Math.max(0, runtime.hp - Math.max(0, damage));
  const phaseIndex = phaseIndexForHp(boss, hp);
  const defeated = hp <= 0;
  return {
    runtime: {
      ...runtime,
      hp,
      phaseIndex,
      defeated,
    },
    phaseChanged: phaseIndex !== runtime.phaseIndex,
    defeated,
  };
}

export function nearestClaimedDock(
  position: Vec2,
  claimedDockIds: IslandId[],
): IslandId {
  const docks = claimedDockIds.length > 0 ? claimedDockIds : (["lantern-quay"] as IslandId[]);
  let best = docks[0] ?? "lantern-quay";
  let bestDist = Number.POSITIVE_INFINITY;
  for (const dockId of docks) {
    const island = getIsland(dockId);
    const d = distance(position, island.position);
    if (d < bestDist) {
      best = dockId;
      bestDist = d;
    }
  }
  return best;
}

export function salvageAfterDefeat(options: {
  position: Vec2;
  claimedDockIds: IslandId[];
  gold: number;
  heat: HeatLevel;
  maxHearts: number;
}): SalvageResult {
  const dockId = nearestClaimedDock(options.position, options.claimedDockIds);
  const repairFee = Math.min(options.gold, heatModifiers(options.heat).repairFee);
  const island = getIsland(dockId);
  return {
    dockId,
    repairFee,
    goldAfter: options.gold - repairFee,
    heartsRestored: options.maxHearts,
    position: dockPoint(island),
  };
}

export function islandIsSafeDock(
  islandId: IslandId,
  claimedDockIds: IslandId[],
): boolean {
  return claimedDockIds.includes(islandId) && ISLANDS.some((island) => island.id === islandId);
}
