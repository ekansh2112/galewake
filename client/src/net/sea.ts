import { loadToken, wsBase } from "./api";
import { roomFromSearch, shardForRoom } from "../core/rooms";

export interface LiveSailor {
  id: string;
  player_id?: string;
  handle: string;
  x: number;
  y: number;
  heading: number;
  speed: number;
  wake: { x: number; y: number }[];
  gold: number;
  zone: number;
  emote: string;
  pennant: boolean;
}

export interface SeaEvent {
  type: string;
  id?: string;
  text?: string;
  target?: string;
  island_id?: string;
  island_name?: string;
  x?: number;
  y?: number;
}

const SESSION_KEY = "galewake.session";

export function loadSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, next);
    return next;
  } catch {
    return `sess-${Math.random().toString(36).slice(2)}`;
  }
}

export class SeaLink {
  socket: WebSocket | null = null;
  sailors: LiveSailor[] = [];
  live = 0;
  connected = false;
  connecting = false;
  events: SeaEvent[] = [];
  room = roomFromSearch(typeof location === "undefined" ? "" : location.search);
  handle = "";
  session = loadSessionId();
  onPresence: ((live: number) => void) | null = null;
  private retryTimer = 0;
  private heartbeat = 0;
  private snapshotWatch = 0;
  private lastStateAt = 0;
  private gotSnapshot = false;

  statusLabel(): string {
    if (this.connected) return "Connected to Live Sea";
    if (this.connecting) return "Reconnecting / Offline Practice";
    return "Reconnecting / Offline Practice";
  }

  connect(handle: string, room = this.room): void {
    const sameSession =
      this.handle === handle &&
      this.room === room &&
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING);
    if (sameSession) return;
    this.handle = handle;
    this.room = room;
    this.close(false);
    this.connecting = true;
    const base = wsBase();
    if (!base) {
      this.connecting = false;
      return;
    }
    try {
      this.socket = new WebSocket(`${base}/ws/sea/${shardForRoom(this.room)}`);
    } catch {
      this.connecting = false;
      this.scheduleRetry();
      return;
    }
    this.socket.addEventListener("open", () => {
      this.connected = true;
      this.connecting = false;
      this.gotSnapshot = false;
      this.socket?.send(
        JSON.stringify({ type: "hello", token: loadToken(), handle, room: this.room, session: this.session }),
      );
      this.startHeartbeat();
      this.watchSnapshot();
      this.onPresence?.(Math.max(this.live, 1));
    });
    this.socket.addEventListener("message", (event) => {
      const data = JSON.parse(String(event.data)) as SeaEvent & {
        players?: LiveSailor[];
        live?: number;
        global_live?: number;
      };
      if (data.type === "snapshot") {
        this.sailors = data.players ?? [];
        this.live = Math.max(data.live ?? 0, this.sailors.length);
        this.gotSnapshot = true;
        this.clearSnapshotWatch();
        this.onPresence?.(this.live);
        return;
      }
      this.events.push(data);
    });
    this.socket.addEventListener("close", () => {
      this.connected = false;
      this.connecting = false;
      this.stopHeartbeat();
      this.scheduleRetry();
    });
    this.socket.addEventListener("error", () => {
      this.connected = false;
    });
  }

  setRoom(room: string): void {
    this.room = room;
    this.close(false);
    if (this.handle) this.connect(this.handle, room);
  }

  takeEvents(): SeaEvent[] {
    const next = this.events;
    this.events = [];
    return next;
  }

  sendState(state: Record<string, unknown>): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    const now = typeof performance === "undefined" ? Date.now() : performance.now();
    if (now - this.lastStateAt < 90) return;
    this.lastStateAt = now;
    this.socket.send(JSON.stringify({ type: "state", ...state }));
  }

  sendPing(): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "ping" }));
    }
  }

  sendEmote(text: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "emote", text }));
    }
  }

  sendBroadside(payload: { x: number; y: number; aim: number }): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "broadside", ...payload }));
    }
  }

  sendBeacon(islandId: string, islandName: string): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "beacon", island_id: islandId, island_name: islandName }));
    }
  }

  close(clearRetry = true): void {
    if (clearRetry && this.retryTimer) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = 0;
    }
    this.stopHeartbeat();
    this.clearSnapshotWatch();
    this.socket?.close();
    this.socket = null;
    this.connected = false;
    this.connecting = false;
  }

  private watchSnapshot(): void {
    this.clearSnapshotWatch();
    this.snapshotWatch = window.setTimeout(() => {
      this.snapshotWatch = 0;
      if (!this.gotSnapshot) this.socket?.close();
    }, 4500);
  }

  private clearSnapshotWatch(): void {
    if (this.snapshotWatch) {
      window.clearTimeout(this.snapshotWatch);
      this.snapshotWatch = 0;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeat = window.setInterval(() => this.sendPing(), 4000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) {
      window.clearInterval(this.heartbeat);
      this.heartbeat = 0;
    }
  }

  private scheduleRetry(): void {
    if (this.retryTimer || !this.handle) return;
    this.connecting = true;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0;
      this.connect(this.handle, this.room);
    }, 1800);
  }
}
