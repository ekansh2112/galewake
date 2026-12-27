"""In-memory WebSocket sea shards for live sailing."""

from __future__ import annotations

import asyncio
import time
from typing import Any

from fastapi import WebSocket

MAX_PLAYERS = 40


class SeaShard:
    def __init__(self, shard_id: str) -> None:
        self.shard_id = shard_id
        self.clients: dict[str, WebSocket] = {}
        self.sailors: dict[str, dict[str, Any]] = {}
        self.crates: dict[str, dict[str, Any]] = {}
        self.lock = asyncio.Lock()

    async def join(self, player_id: str, websocket: WebSocket, handle: str) -> bool:
        async with self.lock:
            if player_id not in self.clients and len(self.clients) >= MAX_PLAYERS:
                return False
            self.clients[player_id] = websocket
            self.sailors[player_id] = {
                "id": player_id,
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
            return True

    async def leave(self, player_id: str) -> None:
        async with self.lock:
            self.clients.pop(player_id, None)
            self.sailors.pop(player_id, None)

    async def update_state(self, player_id: str, payload: dict[str, Any]) -> None:
        async with self.lock:
            sailor = self.sailors.get(player_id)
            if not sailor:
                return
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

    async def emote(self, player_id: str, text: str) -> None:
        async with self.lock:
            sailor = self.sailors.get(player_id)
            if sailor:
                sailor["emote"] = text[:24]
                sailor["updated"] = time.time()

    async def snapshot(self) -> dict[str, Any]:
        async with self.lock:
            return {
                "type": "snapshot",
                "shard": self.shard_id,
                "live": len(self.sailors),
                "players": list(self.sailors.values()),
                "crates": list(self.crates.values()),
            }

    async def broadcast(self, message: dict[str, Any], skip: str | None = None) -> None:
        stale: list[str] = []
        for player_id, socket in list(self.clients.items()):
            if skip and player_id == skip:
                continue
            try:
                await socket.send_json(message)
            except Exception:
                stale.append(player_id)
        for player_id in stale:
            await self.leave(player_id)


class ShardHub:
    def __init__(self) -> None:
        self.shards: dict[str, SeaShard] = {}

    def get(self, shard_id: str) -> SeaShard:
        if shard_id not in self.shards:
            self.shards[shard_id] = SeaShard(shard_id)
        return self.shards[shard_id]


HUB = ShardHub()
