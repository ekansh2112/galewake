"""Per-room Redis presence so private seas never overwrite the public count."""

from __future__ import annotations

import time

from .redis_store import REDIS

PRESENCE_TTL_SEC = 45
ROOMS_KEY = "presence:rooms"


def room_key(shard_id: str) -> str:
    return f"presence:room:{shard_id or 'default'}"


def touch_presence(shard_id: str, player_id: str) -> None:
    if not player_id:
        return
    shard = shard_id or "default"
    REDIS.sadd(ROOMS_KEY, shard)
    REDIS.hset(room_key(shard), player_id, str(time.time()))
    REDIS.expire(room_key(shard), PRESENCE_TTL_SEC * 4)
    REDIS.expire(ROOMS_KEY, PRESENCE_TTL_SEC * 8)


def drop_presence(shard_id: str, player_id: str) -> None:
    if not player_id:
        return
    shard = shard_id or "default"
    REDIS.hdel(room_key(shard), player_id)
    if room_online_count(shard) == 0:
        REDIS.srem(ROOMS_KEY, shard)


def _live_members(shard_id: str) -> list[str]:
    now = time.time()
    live: list[str] = []
    stale: list[str] = []
    for player_id, stamp in REDIS.hgetall(room_key(shard_id)).items():
        try:
            age = now - float(stamp)
        except ValueError:
            stale.append(player_id)
            continue
        if age <= PRESENCE_TTL_SEC:
            live.append(player_id)
        else:
            stale.append(player_id)
    if stale:
        REDIS.hdel(room_key(shard_id), *stale)
    return live


def room_online_count(shard_id: str) -> int:
    return len(_live_members(shard_id or "default"))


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
