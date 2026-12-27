"""Galewake harbor API: auth, verified runs, leaderboards, and live sea shards."""

from __future__ import annotations

import asyncio
import os
import uuid
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import Depends, FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .auth import (
    create_guest,
    current_player,
    decode_token,
    ensure_boat,
    issue_token,
    normalize_handle,
    verify_google_token,
)
from .db import Discovery, Player, Run, Season, get_session, init_db
from .presence import global_online_count, room_online_count, sync_presence_off_loop
from .redis_store import REDIS
from .rules import MODULE_COLUMNS, WAYPOINT_BONUS, plausible_haul, upgrade_cost
from .season import current_season
from .shards import HUB

app = FastAPI(title="Galewake API", version="0.3.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GuestBody(BaseModel):
    handle: str | None = Field(default=None, max_length=24)
    token: str | None = None


class GoogleBody(BaseModel):
    id_token: str
    handle: str | None = None
    guest_token: str | None = None


class BankBody(BaseModel):
    week_key: str | None = None
    banked_gold: int = 0
    islands_charted: int = 0
    pvp_salvaged: int = 0
    contracts_completed: int = 0
    forts_conquered: int = 0
    relics_collected: int = 0
    night_multiplier: float = 1.0
    discoveries: list[dict[str, str]] = Field(default_factory=list)
    waypoint_passes: list[str] = Field(default_factory=list)


class SinkBody(BaseModel):
    week_key: str | None = None
    lost_gold: int = 0
    islands_charted: int = 0
    pvp_salvaged: int = 0


class UpgradeBody(BaseModel):
    module: Literal["wing", "vane", "astrolabe", "plating"]


class BeaconBody(BaseModel):
    island_id: str
    island_name: str
    week_key: str | None = None


def player_payload(player: Player) -> dict[str, Any]:
    boat = player.boat
    return {
        "id": player.id,
        "handle": player.handle,
        "auth_provider": "google" if player.google_sub else "guest",
        "banked_gold": player.banked_gold,
        "upgrades": {
            "wing": boat.wing_rigging_lv if boat else 1,
            "vane": boat.sun_vane_lv if boat else 1,
            "astrolabe": boat.astrolabe_lv if boat else 1,
            "plating": boat.copper_plating_lv if boat else 1,
        },
    }


def ensure_season(session: Session) -> dict[str, Any]:
    info = current_season()
    row = session.get(Season, info["week_key"])
    if row is None:
        row = Season(
            week_key=str(info["week_key"]),
            seed=int(info["seed"]),
            starts_at=datetime.fromisoformat(str(info["starts_at"])),
            ends_at=datetime.fromisoformat(str(info["ends_at"])),
        )
        session.add(row)
        session.commit()
    return info


def rate_limit(key: str, limit: int = 40, window: int = 60) -> None:
    count = REDIS.incr(f"rl:{key}")
    if count == 1:
        REDIS.expire(f"rl:{key}", window)
    if count > limit:
        raise HTTPException(status_code=429, detail="Harbor traffic is busy. Try again shortly.")


def refresh_leaderboards(session: Session, player: Player, week_key: str) -> None:
    weekly = (
        session.query(Run)
        .filter(Run.player_id == player.id, Run.week_key == week_key, Run.outcome == "banked")
        .all()
    )
    weekly_gold = sum(run.banked_gold for run in weekly)
    beacons = session.query(Discovery).filter(Discovery.first_charted_by == player.id).count()
    REDIS.zadd(f"lb:weekly:{week_key}", {player.handle: float(weekly_gold)})
    REDIS.zadd("lb:alltime", {player.handle: float(player.banked_gold)})
    REDIS.zadd(f"lb:beacons:{week_key}", {player.handle: float(beacons)})


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/health")
@app.get("/api/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "galewake",
        "phase": "3",
        "time": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/")
def root() -> dict[str, str]:
    return {"name": "Galewake", "message": "Home Port API is awake."}


@app.post("/api/auth/guest")
def auth_guest(body: GuestBody, session: Session = Depends(get_session)) -> dict[str, Any]:
    rate_limit(f"guest:{body.token or secrets_rate_key()}")
    player = create_guest(session, body.handle, body.token)
    session.commit()
    session.refresh(player)
    ensure_boat(session, player)
    return {"token": issue_token(player), "player": player_payload(player)}


def secrets_rate_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%d%H%M")


@app.post("/api/auth/google")
def auth_google(body: GoogleBody, session: Session = Depends(get_session)) -> dict[str, Any]:
    identity = verify_google_token(body.id_token)
    player = session.query(Player).filter(Player.google_sub == identity["sub"]).one_or_none()
    if player is None and body.guest_token:
        payload = decode_token(body.guest_token)
        player = session.get(Player, payload.get("sub"))
        if player:
            player.google_sub = identity["sub"]
    if player is None:
        handle = normalize_handle(body.handle or identity.get("email", "captain").split("@")[0])
        taken = session.query(Player).filter(Player.handle == handle).one_or_none()
        player = create_guest(session)
        if taken is None:
            player.handle = handle
        player.google_sub = identity["sub"]
    ensure_boat(session, player)
    session.commit()
    session.refresh(player)
    return {"token": issue_token(player), "player": player_payload(player)}


@app.get("/api/me")
def me(player: Player = Depends(current_player)) -> dict[str, Any]:
    return player_payload(player)


@app.get("/api/world/current")
def world_current(session: Session = Depends(get_session)) -> dict[str, Any]:
    info = ensure_season(session)
    discoveries = session.query(Discovery).filter(Discovery.week_key == info["week_key"]).all()
    live = 0
    room = 0
    try:
        live = global_online_count()
        room = room_online_count("default")
    except Exception:
        live = 0
        room = 0
    live = max(live, HUB.online_count())
    room = max(room, HUB.online_count("default"))
    owners = {
        player.id: player.handle
        for player in session.query(Player).filter(
            Player.id.in_({row.first_charted_by for row in discoveries} or {"_"})
        )
    }
    return {
        **info,
        "live_sailors": live,
        "room_sailors": room,
        "discoveries": [
            {
                "island_id": row.island_id,
                "island_name": row.island_name,
                "first_charted_by": owners.get(row.first_charted_by, row.first_charted_by),
                "waypoint_hits": row.waypoint_hits,
            }
            for row in discoveries
        ],
    }


@app.post("/api/beacons/plant")
def plant_beacon(
    body: BeaconBody,
    player: Player = Depends(current_player),
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    rate_limit(f"beacon:{player.id}")
    info = ensure_season(session)
    week_key = body.week_key or str(info["week_key"])
    existing = (
        session.query(Discovery)
        .filter(Discovery.week_key == week_key, Discovery.island_id == body.island_id)
        .one_or_none()
    )
    created = False
    if existing is None:
        session.add(
            Discovery(
                week_key=week_key,
                island_id=body.island_id,
                island_name=body.island_name,
                first_charted_by=player.id,
            )
        )
        session.commit()
        created = True
        refresh_leaderboards(session, player, week_key)
    row = (
        session.query(Discovery)
        .filter(Discovery.week_key == week_key, Discovery.island_id == body.island_id)
        .one()
    )
    owner = session.get(Player, row.first_charted_by)
    return {
        "created": created,
        "island_id": row.island_id,
        "island_name": row.island_name,
        "first_charted_by": owner.handle if owner else row.first_charted_by,
        "waypoint_hits": row.waypoint_hits,
    }


@app.post("/api/runs/bank")
def bank_run(
    body: BankBody,
    player: Player = Depends(current_player),
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    rate_limit(f"bank:{player.id}")
    info = ensure_season(session)
    week_key = body.week_key or str(info["week_key"])
    if not plausible_haul(
        body.banked_gold,
        body.islands_charted,
        body.pvp_salvaged,
        body.contracts_completed,
        body.forts_conquered,
        body.relics_collected,
        body.night_multiplier,
    ):
        raise HTTPException(status_code=400, detail="That haul does not match a fair voyage.")

    awarded_bonus = 0
    new_beacons = 0
    for item in body.discoveries:
        island_id = item.get("island_id") or item.get("id")
        island_name = item.get("island_name") or item.get("name") or "Unnamed Isle"
        if not island_id:
            continue
        existing = (
            session.query(Discovery)
            .filter(Discovery.week_key == week_key, Discovery.island_id == island_id)
            .one_or_none()
        )
        if existing is None:
            session.add(
                Discovery(
                    week_key=week_key,
                    island_id=island_id,
                    island_name=island_name,
                    first_charted_by=player.id,
                )
            )
            new_beacons += 1

    for island_id in body.waypoint_passes:
        discovery = (
            session.query(Discovery)
            .filter(Discovery.week_key == week_key, Discovery.island_id == island_id)
            .one_or_none()
        )
        if discovery is None:
            continue
        discovery.waypoint_hits += 1
        if discovery.first_charted_by != player.id:
            owner = session.get(Player, discovery.first_charted_by)
            if owner:
                owner.banked_gold += WAYPOINT_BONUS
                awarded_bonus += WAYPOINT_BONUS

    player.banked_gold += body.banked_gold
    session.add(
        Run(
            player_id=player.id,
            week_key=week_key,
            banked_gold=body.banked_gold,
            islands_charted=body.islands_charted,
            pvp_salvaged=body.pvp_salvaged,
            outcome="banked",
        )
    )
    session.commit()
    session.refresh(player)
    refresh_leaderboards(session, player, week_key)
    return {
        "player": player_payload(player),
        "banked_now": body.banked_gold,
        "new_beacons": new_beacons,
        "waypoint_bonus_paid": awarded_bonus,
    }


@app.post("/api/runs/sink")
def sink_run(
    body: SinkBody,
    player: Player = Depends(current_player),
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    info = ensure_season(session)
    week_key = body.week_key or str(info["week_key"])
    before = player.banked_gold
    session.add(
        Run(
            player_id=player.id,
            week_key=week_key,
            banked_gold=0,
            islands_charted=body.islands_charted,
            pvp_salvaged=body.pvp_salvaged,
            outcome="sunk",
        )
    )
    session.commit()
    session.refresh(player)
    if player.banked_gold != before:
        player.banked_gold = before
        session.commit()
    return {"player": player_payload(player), "lost_gold": max(0, body.lost_gold), "banked_gold": player.banked_gold}


@app.post("/api/shipyard/upgrade")
def shipyard_upgrade(
    body: UpgradeBody,
    player: Player = Depends(current_player),
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    boat = ensure_boat(session, player)
    column = MODULE_COLUMNS[body.module]
    current = int(getattr(boat, column))
    cost = upgrade_cost(body.module, current)
    if cost is None:
        raise HTTPException(status_code=400, detail="That fitting is already at full sail.")
    if player.banked_gold < cost:
        raise HTTPException(status_code=400, detail="Not enough banked Gold for that fitting.")
    player.banked_gold -= cost
    setattr(boat, column, current + 1)
    session.commit()
    session.refresh(player)
    return {"player": player_payload(player), "spent": cost}


@app.get("/api/leaderboard")
def leaderboard(
    tab: Literal["weekly", "all_time", "beacons"] = "weekly",
    session: Session = Depends(get_session),
) -> dict[str, Any]:
    info = ensure_season(session)
    week_key = str(info["week_key"])
    key = {
        "weekly": f"lb:weekly:{week_key}",
        "all_time": "lb:alltime",
        "beacons": f"lb:beacons:{week_key}",
    }[tab]
    rows = REDIS.zrevrange(key, 0, 24)
    voyages = (
        session.query(Run, Player)
        .join(Player, Player.id == Run.player_id)
        .filter(Run.outcome == "banked", Run.banked_gold > 0)
        .order_by(Run.banked_gold.desc())
        .limit(12)
        .all()
    )
    return {
        "tab": tab,
        "week_key": week_key,
        "rows": [{"handle": handle, "gold": int(score)} for handle, score in rows],
        "voyages": [
            {
                "handle": player.handle,
                "gold": run.banked_gold,
                "week_key": run.week_key,
                "created_at": run.created_at.isoformat() if run.created_at else None,
            }
            for run, player in voyages
        ],
    }


async def live_snapshot(shard) -> dict[str, Any]:
    snap = await shard.snapshot()
    live = max(int(snap.get("live") or 0), len(shard.clients), len(shard.sailors), HUB.online_count(shard.shard_id))
    snap["live"] = live
    snap["online_count"] = live
    snap["global_live"] = max(live, HUB.online_count())
    return snap


async def handle_sea_socket(websocket: WebSocket, shard_id: str) -> None:
    await websocket.accept()
    session_id = ""
    shard = HUB.get(shard_id or "default")
    heartbeat: asyncio.Task | None = None
    last_broadcast = 0.0
    try:
        hello = await asyncio.wait_for(websocket.receive_json(), timeout=8.0)
        token = str(hello.get("token") or websocket.query_params.get("token") or "")
        handle = str(hello.get("handle") or "")
        session = str(hello.get("session") or "").strip() or uuid.uuid4().hex
        if token:
            payload = decode_token(token)
            player_id = str(payload.get("sub"))
            handle = str(payload.get("handle") or handle)
        else:
            player_id = f"anon-{session}"
            handle = handle or f"@sailor_{session[-4:]}"
        session_id = f"{player_id}:{session}"
        joined = await shard.join(session_id, websocket, handle, player_id)
        if not joined:
            await websocket.send_json({"type": "error", "message": "This sea shard is full."})
            await websocket.close()
            return
        await sync_presence_off_loop(shard.shard_id, session_id, shard.sailors.get(session_id), force=True)
        snap = await live_snapshot(shard)
        await shard.broadcast(snap)
        last_broadcast = asyncio.get_running_loop().time()

        async def keep_alive() -> None:
            while True:
                await asyncio.sleep(3.0)
                try:
                    await sync_presence_off_loop(shard.shard_id, session_id, shard.sailors.get(session_id))
                except Exception:
                    break

        heartbeat = asyncio.create_task(keep_alive())
        while True:
            message = await websocket.receive_json()
            kind = message.get("type")
            if kind == "state":
                sailor = await shard.update_state(session_id, message)
            elif kind == "emote":
                sailor = shard.sailors.get(session_id)
                await shard.emote(session_id, str(message.get("text") or "Ahoy!"))
                await shard.broadcast({"type": "emote", "id": session_id, "text": message.get("text")}, skip=session_id)
            elif kind == "beacon":
                sailor = shard.sailors.get(session_id)
                await shard.broadcast({"type": "beacon", "id": session_id, **message}, skip=session_id)
            elif kind == "broadside":
                sailor = shard.sailors.get(session_id)
                await shard.broadcast({"type": "broadside", "id": session_id, **message}, skip=session_id)
            elif kind == "tow":
                sailor = shard.sailors.get(session_id)
                await shard.broadcast({"type": "tow", "id": session_id, **message}, skip=session_id)
            else:
                sailor = shard.sailors.get(session_id)
            asyncio.create_task(sync_presence_off_loop(shard.shard_id, session_id, sailor))
            now = asyncio.get_running_loop().time()
            snap = await live_snapshot(shard)
            if kind == "state":
                if now - last_broadcast >= 0.12:
                    await shard.broadcast(snap)
                    last_broadcast = now
                else:
                    await websocket.send_json(snap)
            else:
                await websocket.send_json(snap)
    except (WebSocketDisconnect, asyncio.TimeoutError, RuntimeError):
        pass
    except HTTPException:
        try:
            await websocket.close()
        except Exception:
            pass
    finally:
        if heartbeat:
            heartbeat.cancel()
        if session_id:
            sailor = shard.sailors.get(session_id)
            left = await shard.leave(session_id, websocket)
            if left:
                await sync_presence_off_loop(shard.shard_id, session_id, sailor, force=True, drop=True)
                try:
                    await shard.broadcast(await live_snapshot(shard))
                except Exception:
                    pass


@app.websocket("/ws/sea/{shard_id}")
async def sea_shard(websocket: WebSocket, shard_id: str) -> None:
    await handle_sea_socket(websocket, shard_id)


@app.websocket("/ws")
async def legacy_sea(websocket: WebSocket) -> None:
    await handle_sea_socket(websocket, "default")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))
