"""In-memory WebSocket sea shards for live sailing."""

from __future__ import annotations

import asyncio
import time
from typing import Any

from fastapi import WebSocket

from .presence import note_local_presence

MAX_PLAYERS = 40


class SeaShard:
    def __init__(self, shard_id: str) -> None:
        self.shard_id = shard_id
        self.clients: dict[str, WebSocket] = {}
        self.sailors: dict[str, dict[str, Any]] = {}
        self.crates: dict[str, dict[str, Any]] = {}
        self.lock = asyncio.Lock()

    async def join(self, session_id: str, websocket: WebSocket, handle: str, player_id: str) -> bool:
        async with self.lock:
            if session_id not in self.clients and len(self.clients) >= MAX_PLAYERS:
                return False
            previous = self.clients.get(session_id)
            self.clients[session_id] = websocket
            self.sailors[session_id] = {
                "id": session_id,
                "player_id": player_id,
                "handle": handle,
                "x": 0,
                "y": 40,
                "heading": 1.57,
                "speed": 0,
                "wake": [],
                "gold": 0,
                "zone": 1,
                "emote": "",
                "pennant": False,
                "updated": time.time(),
            }
        if previous is not None and previous is not websocket:
            try:
                await previous.close()
            except Exception:
                pass
        note_local_presence(self.shard_id, session_id)
        return True

    async def leave(self, session_id: str, websocket: WebSocket | None = None) -> bool:
        async with self.lock:
            current = self.clients.get(session_id)
            if websocket is not None and current is not websocket:
                return False
            self.clients.pop(session_id, None)
            self.sailors.pop(session_id, None)
            return True

    async def update_state(self, session_id: str, payload: dict[str, Any]) -> dict[str, Any] | None:
        async with self.lock:
            sailor = self.sailors.get(session_id)
            if not sailor:
                return None
            sailor.update(
                {
                    "x": float(payload.get("x", sailor["x"])),
                    "y": float(payload.get("y", sailor["y"])),
                    "heading": float(payload.get("heading", sailor["heading"])),
                    "speed": float(payload.get("speed", sailor["speed"])),
                    "wake": payload.get("wake", sailor["wake"])[:18],
                    "gold": int(payload.get("gold", sailor["gold"])),
                    "zone": int(payload.get("zone", sailor["zone"])),
                    "pennant": bool(payload.get("pennant", sailor["pennant"])),
                    "updated": time.time(),
                }
            )
            snapshot = dict(sailor)
        note_local_presence(self.shard_id, session_id)
        return snapshot

    async def emote(self, session_id: str, text: str) -> None:
        async with self.lock:
            sailor = self.sailors.get(session_id)
            if sailor:
                sailor["emote"] = text[:24]
                sailor["updated"] = time.time()

    def merged_players(self) -> list[dict[str, Any]]:
        return list(self.sailors.values())

    async def snapshot(self) -> dict[str, Any]:
        async with self.lock:
            players = self.merged_players()
            live = max(len(players), len(self.clients))
            return {
                "type": "snapshot",
                "shard": self.shard_id,
                "live": live,
                "online_count": live,
                "players": players,
                "crates": list(self.crates.values()),
            }

    async def broadcast(self, message: dict[str, Any], skip: str | None = None) -> None:
        stale: list[str] = []
        for session_id, socket in list(self.clients.items()):
            if skip and session_id == skip:
                continue
            try:
                await socket.send_json(message)
            except Exception:
                stale.append(session_id)
        for session_id in stale:
            await self.leave(session_id)


class ShardHub:
    def __init__(self) -> None:
        self.shards: dict[str, SeaShard] = {}

    def get(self, shard_id: str) -> SeaShard:
        if shard_id not in self.shards:
            self.shards[shard_id] = SeaShard(shard_id)
        return self.shards[shard_id]

    def online_count(self, shard_id: str | None = None) -> int:
        if shard_id:
            shard = self.shards.get(shard_id)
            return len(shard.clients) if shard else 0
        return sum(len(shard.clients) for shard in self.shards.values())


HUB = ShardHub()
