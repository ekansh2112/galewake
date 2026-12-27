export interface VoyageMemory {
  conqueredForts: string[];
  collectedLoot: string[];
  sunkCaptains: string[];
}

export function emptyVoyageMemory(): VoyageMemory {
  return { conqueredForts: [], collectedLoot: [], sunkCaptains: [] };
}

function addUnique(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

export function rememberConquered(memory: VoyageMemory, fortId: string): VoyageMemory {
  return { ...memory, conqueredForts: addUnique(memory.conqueredForts, fortId) };
}

export function rememberCollected(memory: VoyageMemory, lootId: string): VoyageMemory {
  return { ...memory, collectedLoot: addUnique(memory.collectedLoot, lootId) };
}

export function rememberSunk(memory: VoyageMemory, npcId: string): VoyageMemory {
  return { ...memory, sunkCaptains: addUnique(memory.sunkCaptains, npcId) };
}

export function fortStillConquered(memory: VoyageMemory, fortId: string): boolean {
  return memory.conqueredForts.includes(fortId);
}

export function lootStillCollected(memory: VoyageMemory, lootId: string): boolean {
  return memory.collectedLoot.includes(lootId);
}

export function captainStillSunk(memory: VoyageMemory, npcId: string): boolean {
  return memory.sunkCaptains.includes(npcId);
}
