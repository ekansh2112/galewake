"""Per-session Redis presence so two devices never collapse into one sailor."""

from __future__ import annotations

import json
import time
from typing import Any

from .redis_store import REDIS

PRESENCE_TTL_SEC = 45
ROOMS_KEY = "presence:rooms"


def room_key(shard_id: str) -> str:
    return f"presence:room:{shard_id or 'default'}"


def sailor_key(shard_id: str) -> str:
    return f"sea:sailors:{shard_id or 'default'}"


def touch_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    shard = shard_id or "default"
    REDIS.sadd(ROOMS_KEY, shard)
    REDIS.hset(room_key(shard), session_id, str(time.time()))
    REDIS.expire(room_key(shard), PRESENCE_TTL_SEC * 4)
    REDIS.expire(ROOMS_KEY, PRESENCE_TTL_SEC * 8)


def drop_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    shard = shard_id or "default"
    REDIS.hdel(room_key(shard), session_id)
    REDIS.hdel(sailor_key(shard), session_id)
    if room_online_count(shard) == 0:
        REDIS.srem(ROOMS_KEY, shard)


def store_sailor(shard_id: str, session_id: str, sailor: dict[str, Any]) -> None:
    if not session_id:
        return
    payload = dict(sailor)
    payload["updated"] = time.time()
    REDIS.hset(sailor_key(shard_id), session_id, json.dumps(payload))
    REDIS.expire(sailor_key(shard_id), PRESENCE_TTL_SEC * 4)


def remote_sailors(shard_id: str) -> list[dict[str, Any]]:
    now = time.time()
    live: list[dict[str, Any]] = []
    stale: list[str] = []
    for session_id, raw in REDIS.hgetall(sailor_key(shard_id)).items():
        try:
            sailor = json.loads(raw)
            age = now - float(sailor.get("updated") or 0)
        except (TypeError, ValueError, json.JSONDecodeError):
            stale.append(session_id)
            continue
        if age <= PRESENCE_TTL_SEC:
            live.append(sailor)
        else:
            stale.append(session_id)
    if stale:
        REDIS.hdel(sailor_key(shard_id), *stale)
    return live


def _live_members(shard_id: str) -> list[str]:
    now = time.time()
    live: list[str] = []
    stale: list[str] = []
    for session_id, stamp in REDIS.hgetall(room_key(shard_id)).items():
        try:
            age = now - float(stamp)
        except ValueError:
            stale.append(session_id)
            continue
        if age <= PRESENCE_TTL_SEC:
            live.append(session_id)
        else:
            stale.append(session_id)
    if stale:
        REDIS.hdel(room_key(shard_id), *stale)
    return live


def room_online_count(shard_id: str) -> int:
    members = set(_live_members(shard_id or "default"))
    members.update(str(sailor.get("id") or "") for sailor in remote_sailors(shard_id or "default"))
    members.discard("")
    return len(members)


def global_online_count() -> int:
    rooms = REDIS.smembers(ROOMS_KEY) or ["default"]
    seen: set[str] = set()
    empty: list[str] = []
    for shard in rooms:
        members = _live_members(shard)
        if not members:
            empty.append(shard)
            continue
        seen.update(members)
    if empty:
        REDIS.srem(ROOMS_KEY, *empty)
    return len(seen)
