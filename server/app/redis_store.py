"""Upstash Redis REST client with an in-memory fallback."""

from __future__ import annotations

import os
import time
from collections import defaultdict
from typing import Any

import httpx


class MemoryRedis:
    def __init__(self) -> None:
        self.kv: dict[str, str] = {}
        self.expiry: dict[str, float] = {}
        self.zsets: dict[str, dict[str, float]] = defaultdict(dict)
        self.sets: dict[str, set[str]] = defaultdict(set)
        self.hashes: dict[str, dict[str, str]] = defaultdict(dict)

    def _purge(self, key: str) -> None:
        expires = self.expiry.get(key)
        if expires is not None and expires < time.time():
            self.kv.pop(key, None)
            self.sets.pop(key, None)
            self.hashes.pop(key, None)
            self.expiry.pop(key, None)

    def get(self, key: str) -> str | None:
        self._purge(key)
        return self.kv.get(key)

    def set(self, key: str, value: str, ex: int | None = None) -> None:
        self.kv[key] = value
        if ex:
            self.expiry[key] = time.time() + ex
        else:
            self.expiry.pop(key, None)

    def incr(self, key: str) -> int:
        self._purge(key)
        value = int(self.kv.get(key, "0")) + 1
        self.kv[key] = str(value)
        return value

    def expire(self, key: str, seconds: int) -> None:
        self.expiry[key] = time.time() + seconds

    def zadd(self, key: str, mapping: dict[str, float]) -> None:
        self.zsets[key].update(mapping)

    def zrevrange(self, key: str, start: int, end: int) -> list[tuple[str, float]]:
        items = sorted(self.zsets[key].items(), key=lambda item: item[1], reverse=True)
        stop = None if end < 0 else end + 1
        return items[start:stop]

    def sadd(self, key: str, *members: str) -> int:
        before = len(self.sets[key])
        self.sets[key].update(str(member) for member in members)
        return len(self.sets[key]) - before

    def srem(self, key: str, *members: str) -> int:
        removed = 0
        for member in members:
            if str(member) in self.sets[key]:
                self.sets[key].remove(str(member))
                removed += 1
        return removed

    def smembers(self, key: str) -> list[str]:
        self._purge(key)
        return sorted(self.sets[key])

    def scard(self, key: str) -> int:
        self._purge(key)
        return len(self.sets[key])

    def hset(self, key: str, field: str, value: str) -> None:
        self._purge(key)
        self.hashes[key][str(field)] = str(value)

    def hdel(self, key: str, *fields: str) -> int:
        self._purge(key)
        removed = 0
        for field in fields:
            if str(field) in self.hashes[key]:
                del self.hashes[key][str(field)]
                removed += 1
        return removed

    def hgetall(self, key: str) -> dict[str, str]:
        self._purge(key)
        return dict(self.hashes[key])

    def hlen(self, key: str) -> int:
        self._purge(key)
        return len(self.hashes[key])


class UpstashRedis:
    def __init__(self, url: str, token: str) -> None:
        self.url = url.rstrip("/")
        self.token = token

    def _call(self, *parts: Any) -> Any:
        response = httpx.post(
            self.url,
            headers={"Authorization": f"Bearer {self.token}"},
            json=list(parts),
            timeout=8.0,
        )
        response.raise_for_status()
        payload = response.json()
        return payload.get("result")

    def get(self, key: str) -> str | None:
        result = self._call("GET", key)
        return None if result is None else str(result)

    def set(self, key: str, value: str, ex: int | None = None) -> None:
        if ex:
            self._call("SET", key, value, "EX", ex)
        else:
            self._call("SET", key, value)

    def incr(self, key: str) -> int:
        return int(self._call("INCR", key) or 0)

    def expire(self, key: str, seconds: int) -> None:
        self._call("EXPIRE", key, seconds)

    def zadd(self, key: str, mapping: dict[str, float]) -> None:
        args: list[Any] = ["ZADD", key]
        for member, score in mapping.items():
            args.extend([score, member])
        self._call(*args)

    def zrevrange(self, key: str, start: int, end: int) -> list[tuple[str, float]]:
        raw = self._call("ZREVRANGE", key, start, end, "WITHSCORES") or []
        pairs: list[tuple[str, float]] = []
        for index in range(0, len(raw), 2):
            pairs.append((str(raw[index]), float(raw[index + 1])))
        return pairs

    def sadd(self, key: str, *members: str) -> int:
        return int(self._call("SADD", key, *members) or 0)

    def srem(self, key: str, *members: str) -> int:
        return int(self._call("SREM", key, *members) or 0)

    def smembers(self, key: str) -> list[str]:
        raw = self._call("SMEMBERS", key) or []
        return [str(item) for item in raw]

    def scard(self, key: str) -> int:
        return int(self._call("SCARD", key) or 0)

    def hset(self, key: str, field: str, value: str) -> None:
        self._call("HSET", key, field, value)

    def hdel(self, key: str, *fields: str) -> int:
        return int(self._call("HDEL", key, *fields) or 0)

    def hgetall(self, key: str) -> dict[str, str]:
        raw = self._call("HGETALL", key) or []
        if isinstance(raw, dict):
            return {str(k): str(v) for k, v in raw.items()}
        out: dict[str, str] = {}
        for index in range(0, len(raw), 2):
            out[str(raw[index])] = str(raw[index + 1])
        return out

    def hlen(self, key: str) -> int:
        return int(self._call("HLEN", key) or 0)


def build_redis() -> MemoryRedis | UpstashRedis:
    url = os.environ.get("UPSTASH_REDIS_REST_URL", "").strip()
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "").strip()
    if url and token:
        return UpstashRedis(url, token)
    return MemoryRedis()


REDIS = build_redis()
