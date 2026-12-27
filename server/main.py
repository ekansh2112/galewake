"""Galewake Phase 1 API scaffold.

Phase 2 will add Guest + Google auth, Neon Postgres, Upstash Redis,
run verification, Chart Beacon claims, and WebSocket zone shards.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Galewake API",
    version="0.1.0",
    description="Harbor API for Galewake. Phase 1 exposes health only.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "galewake",
        "phase": "1",
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "Galewake",
        "message": "Home Port API is awake. Game client is served separately.",
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
