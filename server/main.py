"""Compatibility entry so `uvicorn main:app` still boots the harbor."""

from app.main import app

__all__ = ["app"]
