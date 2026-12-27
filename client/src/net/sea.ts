import { loadToken, wsBase } from "./api";
import { roomFromSearch, shardForRoom } from "../core/rooms";

export interface LiveSailor {
  id: string;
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

export class SeaLink {
  socket: WebSocket | null = null;
  sailors: LiveSailor[] = [];
  live = 0;
  connected = false;
  connecting = false;
  events: SeaEvent[] = [];
  room = roomFromSearch(typeof location === "undefined" ? "" : location.search);
  handle = "";
  private retryTimer = 0;

  statusLabel(): string {
    if (this.connected) return "Connected to Live Sea";
    if (this.connecting) return "Reconnecting / Offline Practice";
    return "Reconnecting / Offline Practice";
  }

  connect(handle: string, room = this.room): void {
    this.handle = handle;
    this.room = room;
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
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
      this.socket?.send(JSON.stringify({ type: "hello", token: loadToken(), handle, room: this.room }));
    });
    this.socket.addEventListener("message", (event) => {
      const data = JSON.parse(String(event.data)) as SeaEvent & { players?: LiveSailor[]; live?: number };
      if (data.type === "snapshot") {
        this.sailors = data.players ?? [];
        this.live = data.live ?? this.sailors.length;
        return;
      }
      this.events.push(data);
    });
    this.socket.addEventListener("close", () => {
      this.connected = false;
      this.connecting = false;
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
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "state", ...state }));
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
    this.socket?.close();
    this.socket = null;
    this.connected = false;
    this.connecting = false;
  }

  private scheduleRetry(): void {
    if (this.retryTimer || !this.handle) return;
    this.connecting = true;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = 0;
      this.connect(this.handle, this.room);
    }, 2500);
  }
}
