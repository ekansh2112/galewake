import type {
  NeedleId,
  NeedleKind,
  NeedleReading,
  RumorDef,
  RumorProgress,
  Vec2,
  WindglassReading,
  WindglassTargetDef,
} from "./types";
import { allRumors, allTargets, distance } from "./worldData";

const NEEDLE_KIND: Record<NeedleId, NeedleKind> = {
  gold: "trade-bell",
  crimson: "danger-flare",
  cyan: "relic-hum",
};

const WOBBLE_AMPLITUDE = 0.42;
const LOCK_RANGE = 220;

export function createEmptyRumorProgress(): RumorProgress {
  return {
    collectedIds: [],
    confirmedTargetIds: [],
    claimedTargetIds: [],
  };
}

export function bearingTo(from: Vec2, to: Vec2): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function collectRumor(
  progress: RumorProgress,
  rumorId: string,
  rumors: RumorDef[] = allRumors(),
): RumorProgress {
  const rumor = rumors.find((entry) => entry.id === rumorId);
  if (!rumor) {
    throw new Error(`Unknown rumor: ${rumorId}`);
  }
  const collectedIds = unique([...progress.collectedIds, rumor.id]);
  const confirmedTargetIds = unique([
    ...progress.confirmedTargetIds,
    rumor.targetId,
  ]);
  return { ...progress, collectedIds, confirmedTargetIds };
}

export function claimTarget(
  progress: RumorProgress,
  targetId: string,
): RumorProgress {
  return {
    ...progress,
    claimedTargetIds: unique([...progress.claimedTargetIds, targetId]),
  };
}

export function isTargetConfirmed(
  progress: RumorProgress,
  targetId: string,
): boolean {
  return progress.confirmedTargetIds.includes(targetId);
}

export function isTargetClaimed(
  progress: RumorProgress,
  targetId: string,
): boolean {
  return progress.claimedTargetIds.includes(targetId);
}

function unclaimedTargetsForNeedle(
  needle: NeedleId,
  progress: RumorProgress,
  targets: WindglassTargetDef[],
): WindglassTargetDef[] {
  return targets.filter(
    (target) =>
      target.needle === needle && !progress.claimedTargetIds.includes(target.id),
  );
}

function nearestTarget(
  from: Vec2,
  targets: WindglassTargetDef[],
): WindglassTargetDef | undefined {
  let best: WindglassTargetDef | undefined;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const target of targets) {
    const d = distance(from, target.position);
    if (d < bestDist) {
      best = target;
      bestDist = d;
    }
  }
  return best;
}

/**
 * Unconfirmed needles wobble around the true bearing.
 * Confirmed rumors / whispers lock the needle; close range also tightens wobble.
 */
export function wobbleFor(options: {
  confirmed: boolean;
  distance: number;
  timeMs: number;
  needle: NeedleId;
}): number {
  if (options.confirmed) {
    return 0;
  }
  const closeness = Math.max(0, 1 - options.distance / 1800);
  const amplitude = WOBBLE_AMPLITUDE * (1 - closeness * 0.55);
  const seed =
    options.needle === "gold" ? 0.7 : options.needle === "crimson" ? 1.9 : 3.1;
  return Math.sin(options.timeMs / 380 + seed) * amplitude;
}

export function readNeedle(
  needle: NeedleId,
  ship: Vec2,
  progress: RumorProgress,
  timeMs: number,
  targets: WindglassTargetDef[] = allTargets(),
): NeedleReading {
  const candidates = unclaimedTargetsForNeedle(needle, progress, targets);
  const confirmedCandidates = candidates.filter((entry) =>
    isTargetConfirmed(progress, entry.id),
  );
  const target = nearestTarget(
    ship,
    confirmedCandidates.length > 0 ? confirmedCandidates : candidates,
  );
  if (!target) {
    return {
      needle,
      kind: NEEDLE_KIND[needle],
      targetId: null,
      targetName: null,
      bearingRad: 0,
      wobbleRad: 0,
      locked: false,
      confirmed: false,
      distance: null,
    };
  }
  const dist = distance(ship, target.position);
  const confirmed = isTargetConfirmed(progress, target.id);
  const wobbleRad = wobbleFor({
    confirmed,
    distance: dist,
    timeMs,
    needle,
  });
  const locked = confirmed || dist <= LOCK_RANGE;
  return {
    needle,
    kind: NEEDLE_KIND[needle],
    targetId: target.id,
    targetName: target.name,
    bearingRad: bearingTo(ship, target.position) + (locked && confirmed ? 0 : wobbleRad),
    wobbleRad: locked && confirmed ? 0 : wobbleRad,
    locked,
    confirmed,
    distance: dist,
  };
}

export function readWindglass(
  ship: Vec2,
  progress: RumorProgress,
  timeMs: number,
  targets: WindglassTargetDef[] = allTargets(),
): WindglassReading {
  return {
    gold: readNeedle("gold", ship, progress, timeMs, targets),
    crimson: readNeedle("crimson", ship, progress, timeMs, targets),
    cyan: readNeedle("cyan", ship, progress, timeMs, targets),
  };
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
