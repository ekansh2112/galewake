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

export function contractObjective(progress: ContractProgress | null, x: number, y: number): string {
  if (!progress) return "⚓ Choose a contract at Safe Harbor";
  if (progress.complete) return `✅ ${progress.contract.title} complete · bank or chain another`;
  const dist = Math.round(Math.hypot(progress.contract.x - x, progress.contract.y - y));
  if (progress.contract.kind === "salvage") {
    return `${progress.contract.icon} ${progress.contract.title} ${progress.progress}/${progress.contract.needed} · ${dist}m`;
  }
  return `${progress.contract.icon} ${progress.contract.targetName} · ${dist}m`;
}
