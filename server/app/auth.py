"""Guest JWT sessions and Google ID token verification."""

from __future__ import annotations

import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .db import Boat, Player, STARTING_GOLD, get_session

JWT_SECRET = os.environ.get("JWT_SECRET", "galewake-dev-secret-change-me")
JWT_ALG = "HS256"
bearer = HTTPBearer(auto_error=False)


def normalize_handle(handle: str) -> str:
    cleaned = "".join(ch for ch in handle.strip().lstrip("@") if ch.isalnum() or ch == "_")
    body = (cleaned[:16] or "captain").lower()
    return f"@{body}"


def unique_guest_handle(session: Session) -> str:
    for _ in range(48):
        handle = f"@sailor_{secrets.token_hex(2)}"
        existing = session.query(Player).filter(Player.handle == handle).one_or_none()
        if existing is None:
            return handle
    return f"@sailor_{secrets.token_hex(4)}"


def issue_token(player: Player) -> str:
    payload = {
        "sub": player.id,
        "handle": player.handle,
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


def decode_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Captain session expired. Sign in again.") from exc


def verify_google_token(id_token: str) -> dict[str, str]:
    if os.environ.get("GALWAKE_AUTH_TEST") == "1" and id_token.startswith("test:"):
        _, sub, email = (id_token.split(":", 2) + ["", ""])[:3]
        if not sub:
            raise HTTPException(status_code=401, detail="Google sign-in could not be verified.")
        return {"sub": sub, "email": email or f"{sub}@galewake.test"}

    client_id = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
    if not client_id:
        raise HTTPException(
            status_code=503,
            detail="Google berth is not configured yet. Guest sailing is ready now.",
        )
    try:
        response = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=8.0,
        )
        response.raise_for_status()
        data = response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=401, detail="Google sign-in could not be verified.") from exc
    if data.get("aud") != client_id or not data.get("sub"):
        raise HTTPException(status_code=401, detail="Google sign-in could not be verified.")
    return {"sub": str(data["sub"]), "email": str(data.get("email") or "")}


def ensure_boat(session: Session, player: Player) -> Boat:
    if player.boat:
        return player.boat
    boat = Boat(player_id=player.id)
    session.add(boat)
    session.flush()
    player.boat = boat
    return boat


def player_from_token(session: Session, token: str | None) -> Player | None:
    if not token:
        return None
    try:
        payload = decode_token(token)
    except HTTPException:
        return None
    player = session.get(Player, payload.get("sub"))
    if player is None:
        return None
    ensure_boat(session, player)
    return player


def create_guest(session: Session, handle: str | None = None, token: str | None = None) -> Player:
    """Resume a signed guest session, otherwise mint a unique sailor. Never bind by typed handle."""
    resumed = player_from_token(session, token)
    if resumed is not None:
        return resumed
    _ = handle  # ignored: typed handles must not claim an existing captain
    player = Player(handle=unique_guest_handle(session), banked_gold=STARTING_GOLD)
    session.add(player)
    session.flush()
    ensure_boat(session, player)
    return player


def current_player(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    session: Session = Depends(get_session),
) -> Player:
    if creds is None:
        raise HTTPException(status_code=401, detail="Sign in as a captain first.")
    payload = decode_token(creds.credentials)
    player = session.get(Player, payload.get("sub"))
    if player is None:
        raise HTTPException(status_code=401, detail="Captain session expired. Sign in again.")
    ensure_boat(session, player)
    return player
