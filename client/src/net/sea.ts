import { loadToken, wsBase } from "./api";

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
  events: SeaEvent[] = [];

  connect(handle: string): void {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.close();
    try {
      this.socket = new WebSocket(`${wsBase()}/ws/sea/default`);
    } catch {
      return;
    }
    this.socket.addEventListener("open", () => {
      this.connected = true;
      this.socket?.send(JSON.stringify({ type: "hello", token: loadToken(), handle }));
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
    });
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

  close(): void {
    this.socket?.close();
    this.socket = null;
    this.connected = false;
  }
}
