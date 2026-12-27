import { regionById, type RegionId } from "./archipelago";

export type ContractKind = "bounty" | "siege" | "salvage";

export interface ContractDef {
  id: string;
  kind: ContractKind;
  title: string;
  icon: string;
  region: RegionId;
  regionName: string;
  reward: number;
  targetId: string;
  targetName: string;
  x: number;
  y: number;
  needed: number;
  objective: string;
  howTo: string;
}

export interface ContractProgress {
  contract: ContractDef;
  progress: number;
  complete: boolean;
}

export function harborContracts(): ContractDef[] {
  return [
    {
      id: "contract:redwake",
      kind: "bounty",
      title: "Bounty Hunt",
      icon: "☠️",
      region: "ember_caldera",
      regionName: regionById("ember_caldera").name,
      reward: 360,
      targetId: "npc:redwake",
      targetName: "Captain Redwake",
      x: 610,
      y: -610,
      needed: 1,
      objective: "Sink Captain Redwake's boss galleon in Ember Caldera.",
      howTo: "Follow the beacon, dodge the 3-shot fan volley, and sink the boss.",
    },
    {
      id: "contract:galehold",
      kind: "siege",
      title: "Fort Siege",
      icon: "🏰",
      region: "storm_belt",
      regionName: regionById("storm_belt").name,
      reward: 420,
      targetId: "fort:storm",
      targetName: "Galehold",
      x: -700,
      y: 560,
      needed: 1,
      objective: "Break Galehold in the Storm Belt and hoist your flag.",
      howTo: "Shoot the 3 powder kegs, drain fort HP, then hold the capture ring.",
    },
    {
      id: "contract:relics",
      kind: "salvage",
      title: "Relic Salvage",
      icon: "💎",
      region: "wreckers_graveyard",
      regionName: regionById("wreckers_graveyard").name,
      reward: 280,
      targetId: "relic:wreck",
      targetName: "Sunken Relics",
      x: -640,
      y: -640,
      needed: 3,
      objective: "Haul 3 glowing relics from Wreckers' Graveyard.",
      howTo: "Sail into each cyan sonar ring for 1.5s, then survive the ambush.",
    },
  ];
}

export function startContract(contract: ContractDef): ContractProgress {
  return { contract, progress: 0, complete: false };
}

export function noteBounty(progress: ContractProgress, npcId: string): ContractProgress {
  if (progress.complete || progress.contract.kind !== "bounty" || progress.contract.targetId !== npcId) return progress;
  return { ...progress, progress: 1, complete: true };
}

export function noteSiege(progress: ContractProgress, fortId: string): ContractProgress {
  if (progress.complete || progress.contract.kind !== "siege" || progress.contract.targetId !== fortId) return progress;
  return { ...progress, progress: 1, complete: true };
}

export function noteRelic(progress: ContractProgress, region: RegionId): ContractProgress {
  if (progress.complete || progress.contract.kind !== "salvage" || progress.contract.region !== region) return progress;
  const next = progress.progress + 1;
  return { ...progress, progress: next, complete: next >= progress.contract.needed };
}

export function contractBriefing(contract: ContractDef): string {
  return `${contract.icon} ${contract.title}: ${contract.objective} → ${contract.howTo} → ${contract.reward} g`;
}

export function contractObjective(
  progress: ContractProgress | null,
  x: number,
  y: number,
  goal?: { x: number; y: number },
): string {
  if (!progress) return "⚓ Choose a contract at Safe Harbor";
  if (progress.complete) return `✅ ${progress.contract.title} complete · Push Deeper or Sail to Bank`;
  const tx = goal?.x ?? progress.contract.x;
  const ty = goal?.y ?? progress.contract.y;
  const dist = Math.round(Math.hypot(tx - x, ty - y));
  if (progress.contract.kind === "salvage") {
    return `${progress.contract.icon} Salvage ${progress.progress}/${progress.contract.needed} · ${dist}m`;
  }
  if (progress.contract.kind === "siege") {
    return `${progress.contract.icon} Siege ${progress.contract.targetName} · ${dist}m`;
  }
  return `${progress.contract.icon} Hunt ${progress.contract.targetName} · ${dist}m`;
}
