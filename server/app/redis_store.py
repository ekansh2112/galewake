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

    def _purge(self, key: str) -> None:
        expires = self.expiry.get(key)
        if expires is not None and expires < time.time():
            self.kv.pop(key, None)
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


def build_redis() -> MemoryRedis | UpstashRedis:
    url = os.environ.get("UPSTASH_REDIS_REST_URL", "").strip()
    token = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "").strip()
    if url and token:
        return UpstashRedis(url, token)
    return MemoryRedis()


REDIS = build_redis()
