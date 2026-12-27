import type { CaptainProfile } from "../core/types";

export type GameEvents = {
  hud: HudSnapshot;
  screen: ScreenName;
  discovery: DiscoveryPayload | null;
  toast: string;
  ranks: RankTab;
  "ui:setSail": void;
  "ui:homePort": void;
  "ui:upgrade": ModuleId;
  "ui:claim": void;
  "ui:keepSailing": void;
  "ui:gust": void;
  "ui:broadside": void;
  "ui:emote": string;
  "ui:toggleMap": void;
  "ui:openRanks": void;
  "ui:closeRanks": void;
  "ui:guest": string;
  "ui:google": void;
  "ui:joystick": { x: number; y: number };
  "ui:ranksTab": RankTab;
  "ui:mute": void;
  "ui:bankDock": void;
  "ui:repairDock": void;
  profile: CaptainProfile;
  harbor: { awake: boolean };
};

export type ScreenName = "welcome" | "port" | "sail" | "ranks" | "sunk";
export type RankTab = "weekly" | "charted" | "alltime";
export type ModuleId = "wing" | "vane" | "astrolabe" | "plating";

export interface HudSnapshot {
  zoneName: string;
  zoneId: 1 | 2 | 3 | 4;
  liveSailors: number;
  hearts: number;
  maxHearts: number;
  unbankedGold: number;
  bankedGold: number;
  cargo: number;
  cargoCap: number;
  gust: number;
  gustReady: boolean;
  drafting: boolean;
  draftLabel: string;
  nearIsland: boolean;
  islandHint: string;
  inPort: boolean;
  pvp: boolean;
  towing: boolean;
  handle: string;
  astrolabeLevel: number;
  playerX: number;
  playerY: number;
  heading: number;
  atlasRange: number;
  mapOpen: boolean;
  mobile: boolean;
  muted: boolean;
  compass: string;
  combatFeed: string;
  damageFlash: boolean;
  outpostPrompt: string;
  gustRatio: number;
}

export interface DiscoveryPayload {
  islandId: string;
  name: string;
  zoneName: string;
  landmarkIndex: number;
  landmarkCount: number;
  lore: string;
  chestGold: number;
  waypointBonus: number;
  firstCharted: boolean;
  plaque: string;
  previewGoldFrom: number;
  previewGoldTo: number;
  cargo: number;
  cargoCap: number;
}

type Handler<T> = (payload: T) => void;

class EventBus {
  private listeners = new Map<string, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    const set = this.listeners.get(event) ?? new Set();
    set.add(handler as Handler<unknown>);
    this.listeners.set(event, set);
    return () => set.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) handler(payload);
  }
}

export const bus = new EventBus();
