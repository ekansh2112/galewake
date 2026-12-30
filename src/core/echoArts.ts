import type {
  CombatStance,
  EchoArtId,
  EchoLoadout,
} from "./types";
import { ECHO_SOCKET_CAP } from "./types";

export interface EchoArtDef {
  id: EchoArtId;
  name: string;
  unlockBossId: string;
  maxCharge: number;
  chargePerHit: number;
  cooldownMs: number;
  sea: EchoArtEffect;
  foot: EchoArtEffect;
}

export interface EchoArtEffect {
  damage: number;
  radius: number;
  durationMs: number;
  speedBonus: number;
  description: string;
}

export const ECHO_ARTS: Record<EchoArtId, EchoArtDef> = {
  "tempest-blade": {
    id: "tempest-blade",
    name: "Tempest Blade",
    unlockBossId: "harbor-reeve",
    maxCharge: 100,
    chargePerHit: 18,
    cooldownMs: 8000,
    sea: {
      damage: 28,
      radius: 90,
      durationMs: 600,
      speedBonus: 0.2,
      description: "A gale-cut broadside that shoves nearby hulls.",
    },
    foot: {
      damage: 22,
      radius: 48,
      durationMs: 420,
      speedBonus: 0.35,
      description: "A lunging cutlass arc with a short dash.",
    },
  },
  cinderwake: {
    id: "cinderwake",
    name: "Cinderwake",
    unlockBossId: "kiln-colossus",
    maxCharge: 100,
    chargePerHit: 16,
    cooldownMs: 9000,
    sea: {
      damage: 18,
      radius: 120,
      durationMs: 2400,
      speedBonus: 0,
      description: "Leaves a burning wake that scorches pursuers.",
    },
    foot: {
      damage: 14,
      radius: 70,
      durationMs: 1800,
      speedBonus: 0,
      description: "Ignites the ground in a short ring.",
    },
  },
  tidebreaker: {
    id: "tidebreaker",
    name: "Tidebreaker",
    unlockBossId: "glass-tide-maw",
    maxCharge: 120,
    chargePerHit: 20,
    cooldownMs: 10000,
    sea: {
      damage: 34,
      radius: 140,
      durationMs: 800,
      speedBonus: 0.1,
      description: "A crushing wave that staggers sea foes.",
    },
    foot: {
      damage: 26,
      radius: 64,
      durationMs: 500,
      speedBonus: 0,
      description: "A ground slam that knocks infantry back.",
    },
  },
  "ash-shadow": {
    id: "ash-shadow",
    name: "Ash-Shadow",
    unlockBossId: "mire-cantor",
    maxCharge: 90,
    chargePerHit: 14,
    cooldownMs: 11000,
    sea: {
      damage: 12,
      radius: 80,
      durationMs: 1600,
      speedBonus: 0.45,
      description: "Veils the ship in ash and slips past patrols.",
    },
    foot: {
      damage: 20,
      radius: 40,
      durationMs: 900,
      speedBonus: 0.5,
      description: "A blink-step behind the target.",
    },
  },
};

export const ECHO_ART_IDS = Object.keys(ECHO_ARTS) as EchoArtId[];

export function createEmptyEchoLoadout(): EchoLoadout {
  const charge = {} as Record<EchoArtId, number>;
  const cooldownRemainingMs = {} as Record<EchoArtId, number>;
  for (const id of ECHO_ART_IDS) {
    charge[id] = 0;
    cooldownRemainingMs[id] = 0;
  }
  return {
    unlocked: [],
    sockets: [null, null],
    charge,
    cooldownRemainingMs,
  };
}

export function unlockEchoArt(
  loadout: EchoLoadout,
  artId: EchoArtId,
): EchoLoadout {
  if (loadout.unlocked.includes(artId)) {
    return loadout;
  }
  return { ...loadout, unlocked: [...loadout.unlocked, artId] };
}

export function equippedCount(loadout: EchoLoadout): number {
  return loadout.sockets.filter((slot) => slot !== null).length;
}

export function equipEchoArt(
  loadout: EchoLoadout,
  artId: EchoArtId,
  socketIndex: 0 | 1,
): EchoLoadout {
  if (!loadout.unlocked.includes(artId)) {
    throw new Error(`${artId} is not unlocked`);
  }
  if (socketIndex < 0 || socketIndex >= ECHO_SOCKET_CAP) {
    throw new Error(`Socket ${socketIndex} exceeds the ${ECHO_SOCKET_CAP}-socket cap`);
  }
  const other = socketIndex === 0 ? 1 : 0;
  if (loadout.sockets[other] === artId) {
    throw new Error(`${artId} is already socketed`);
  }
  const sockets: [EchoArtId | null, EchoArtId | null] = [
    loadout.sockets[0],
    loadout.sockets[1],
  ];
  sockets[socketIndex] = artId;
  if (equippedCount({ ...loadout, sockets }) > ECHO_SOCKET_CAP) {
    throw new Error("Echo Art socket cap exceeded");
  }
  return { ...loadout, sockets };
}

export function unequipSocket(
  loadout: EchoLoadout,
  socketIndex: 0 | 1,
): EchoLoadout {
  const sockets: [EchoArtId | null, EchoArtId | null] = [
    loadout.sockets[0],
    loadout.sockets[1],
  ];
  sockets[socketIndex] = null;
  return { ...loadout, sockets };
}

export function addCharge(
  loadout: EchoLoadout,
  artId: EchoArtId,
  amount?: number,
): EchoLoadout {
  const def = ECHO_ARTS[artId];
  const next = Math.min(
    def.maxCharge,
    (loadout.charge[artId] ?? 0) + (amount ?? def.chargePerHit),
  );
  return {
    ...loadout,
    charge: { ...loadout.charge, [artId]: next },
  };
}

export function tickCooldowns(loadout: EchoLoadout, dtMs: number): EchoLoadout {
  const cooldownRemainingMs = { ...loadout.cooldownRemainingMs };
  for (const id of ECHO_ART_IDS) {
    cooldownRemainingMs[id] = Math.max(0, (cooldownRemainingMs[id] ?? 0) - dtMs);
  }
  return { ...loadout, cooldownRemainingMs };
}

export function canActivate(loadout: EchoLoadout, artId: EchoArtId): boolean {
  if (!loadout.sockets.includes(artId)) {
    return false;
  }
  const def = ECHO_ARTS[artId];
  return (
    (loadout.charge[artId] ?? 0) >= def.maxCharge &&
    (loadout.cooldownRemainingMs[artId] ?? 0) <= 0
  );
}

export function activateEchoArt(
  loadout: EchoLoadout,
  artId: EchoArtId,
  stance: CombatStance,
): { loadout: EchoLoadout; effect: EchoArtEffect } {
  if (!canActivate(loadout, artId)) {
    throw new Error(`${artId} is not ready`);
  }
  const def = ECHO_ARTS[artId];
  return {
    loadout: {
      ...loadout,
      charge: { ...loadout.charge, [artId]: 0 },
      cooldownRemainingMs: {
        ...loadout.cooldownRemainingMs,
        [artId]: def.cooldownMs,
      },
    },
    effect: stance === "sea" ? def.sea : def.foot,
  };
}

export function echoArtForBoss(bossId: string): EchoArtId | undefined {
  return ECHO_ART_IDS.find((id) => ECHO_ARTS[id].unlockBossId === bossId);
}
