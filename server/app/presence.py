"""Per-session presence. Live WS snapshots read in-memory sailors; Redis sync is throttled."""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any

from .redis_store import REDIS

PRESENCE_TTL_SEC = 45
PRESENCE_SYNC_SEC = 15
REDIS_SYNC_TIMEOUT_SEC = 1.5
ROOMS_KEY = "presence:rooms"

_LOCAL_ROOMS: dict[str, dict[str, float]] = {}
_LAST_SYNC: dict[str, float] = {}
_REDIS_CALLS = 0


def redis_call_count() -> int:
    return _REDIS_CALLS


def reset_presence_state() -> None:
    _LOCAL_ROOMS.clear()
    _LAST_SYNC.clear()
    global _REDIS_CALLS
    _REDIS_CALLS = 0


def room_key(shard_id: str) -> str:
    return f"presence:room:{shard_id or 'default'}"


def sailor_key(shard_id: str) -> str:
    return f"sea:sailors:{shard_id or 'default'}"


def note_local_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    shard = shard_id or "default"
    _LOCAL_ROOMS.setdefault(shard, {})[session_id] = time.time()


def drop_local_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    shard = shard_id or "default"
    room = _LOCAL_ROOMS.get(shard)
    if not room:
        return
    room.pop(session_id, None)
    if not room:
        _LOCAL_ROOMS.pop(shard, None)
    _LAST_SYNC.pop(session_id, None)


def local_room_count(shard_id: str) -> int:
    now = time.time()
    room = _LOCAL_ROOMS.get(shard_id or "default") or {}
    live = [session_id for session_id, stamp in room.items() if now - stamp <= PRESENCE_TTL_SEC]
    return len(live)


def local_global_count() -> int:
    now = time.time()
    seen: set[str] = set()
    for room in _LOCAL_ROOMS.values():
        for session_id, stamp in room.items():
            if now - stamp <= PRESENCE_TTL_SEC:
                seen.add(session_id)
    return len(seen)


def touch_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    note_local_presence(shard_id, session_id)
    shard = shard_id or "default"
    _count_redis(4)
    REDIS.sadd(ROOMS_KEY, shard)
    REDIS.hset(room_key(shard), session_id, str(time.time()))
    REDIS.expire(room_key(shard), PRESENCE_TTL_SEC * 4)
    REDIS.expire(ROOMS_KEY, PRESENCE_TTL_SEC * 8)


def drop_presence(shard_id: str, session_id: str) -> None:
    if not session_id:
        return
    drop_local_presence(shard_id, session_id)
    shard = shard_id or "default"
    _count_redis(3)
    REDIS.hdel(room_key(shard), session_id)
    REDIS.hdel(sailor_key(shard), session_id)
    if room_online_count(shard) == 0:
        REDIS.srem(ROOMS_KEY, shard)


def store_sailor(shard_id: str, session_id: str, sailor: dict[str, Any]) -> None:
    if not session_id:
        return
    payload = dict(sailor)
    payload["updated"] = time.time()
    _count_redis(2)
    REDIS.hset(sailor_key(shard_id), session_id, json.dumps(payload))
    REDIS.expire(sailor_key(shard_id), PRESENCE_TTL_SEC * 4)


def remote_sailors(shard_id: str) -> list[dict[str, Any]]:
    now = time.time()
    live: list[dict[str, Any]] = []
    stale: list[str] = []
    _count_redis(1)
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
    _count_redis(1)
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
    members.update((_LOCAL_ROOMS.get(shard_id or "default") or {}).keys())
    members.discard("")
    return max(len(members), local_room_count(shard_id))


def global_online_count() -> int:
    _count_redis(1)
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
    return max(len(seen), local_global_count())


def should_sync_presence(session_id: str, force: bool = False) -> bool:
    if not session_id:
        return False
    now = time.time()
    last = _LAST_SYNC.get(session_id, 0)
    if not force and now - last < PRESENCE_SYNC_SEC:
        return False
    _LAST_SYNC[session_id] = now
    return True


async def sync_presence_off_loop(
    shard_id: str,
    session_id: str,
    sailor: dict[str, Any] | None,
    *,
    force: bool = False,
    drop: bool = False,
) -> None:
    if not session_id:
        return
    if drop:
        drop_local_presence(shard_id, session_id)
    else:
        note_local_presence(shard_id, session_id)
        if not should_sync_presence(session_id, force=force):
            return

    def _work() -> None:
        try:
            if drop:
                drop_presence(shard_id, session_id)
            else:
                touch_presence(shard_id, session_id)
                if sailor:
                    store_sailor(shard_id, session_id, sailor)
        except Exception:
            return

    try:
        await asyncio.wait_for(asyncio.to_thread(_work), timeout=REDIS_SYNC_TIMEOUT_SEC)
    except Exception:
        return


def _count_redis(amount: int) -> None:
    global _REDIS_CALLS
    _REDIS_CALLS += amount
