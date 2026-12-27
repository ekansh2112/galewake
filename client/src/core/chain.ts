import { harborContracts, type ContractDef } from "./contracts";

export function chainMultiplier(chainIndex: number): number {
  if (chainIndex >= 2) return 2;
  if (chainIndex >= 1) return 1.5;
  return 1;
}

export function nextChainContract(completedId: string, chainIndex: number): ContractDef {
  const board = harborContracts();
  const current = board.findIndex((item) => item.id === completedId);
  const next = board[(Math.max(0, current) + 1) % board.length]!;
  const scale = chainMultiplier(chainIndex + 1);
  return {
    ...next,
    id: `${next.id}:chain:${chainIndex + 1}`,
    reward: Math.round(next.reward * scale),
    title: `${next.title} · Deeper`,
    objective: `${next.objective} Push deeper for ${scale.toFixed(1)}× gold.`,
  };
}

export function bankBeacon(): { x: number; y: number; name: string } {
  return { x: 0, y: 18, name: "Safe Harbor" };
}
