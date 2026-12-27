"""SQLAlchemy models and session helpers.

Uses DATABASE_URL when set (Neon Postgres). Falls back to local SQLite
so tests and offline harbor boots still work.
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String, UniqueConstraint, create_engine, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker

STARTING_GOLD = 800


def database_url() -> str:
    url = os.environ.get("DATABASE_URL", "").strip()
    if url:
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg://", 1)
        elif url.startswith("postgresql://") and "+psycopg" not in url:
            url = url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url
    path = os.environ.get("SQLITE_PATH", os.path.join(os.path.dirname(__file__), "..", "galewake.db"))
    return f"sqlite:///{os.path.abspath(path)}"


ENGINE = None
SessionLocal = None


def configure_engine() -> None:
    global ENGINE, SessionLocal
    url = database_url()
    ENGINE = create_engine(
        url,
        connect_args={"check_same_thread": False} if url.startswith("sqlite") else {},
        pool_pre_ping=True,
    )
    SessionLocal = sessionmaker(bind=ENGINE, autoflush=False, autocommit=False)


configure_engine()


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Player(Base):
    __tablename__ = "players"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    handle: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    google_sub: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    banked_gold: Mapped[int] = mapped_column(Integer, default=STARTING_GOLD, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    boat: Mapped["Boat"] = relationship(back_populates="player", uselist=False)


class Boat(Base):
    __tablename__ = "boats"

    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), primary_key=True)
    wing_rigging_lv: Mapped[int] = mapped_column(Integer, default=1)
    sun_vane_lv: Mapped[int] = mapped_column(Integer, default=1)
    astrolabe_lv: Mapped[int] = mapped_column(Integer, default=1)
    copper_plating_lv: Mapped[int] = mapped_column(Integer, default=1)

    player: Mapped[Player] = relationship(back_populates="boat")


class Season(Base):
    __tablename__ = "seasons"

    week_key: Mapped[str] = mapped_column(String(16), primary_key=True)
    seed: Mapped[int] = mapped_column(BigInteger, nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Discovery(Base):
    __tablename__ = "discoveries"
    __table_args__ = (UniqueConstraint("week_key", "island_id", name="uq_discovery_week_island"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    week_key: Mapped[str] = mapped_column(String(16), nullable=False)
    island_id: Mapped[str] = mapped_column(String(64), nullable=False)
    island_name: Mapped[str] = mapped_column(String(80), nullable=False)
    first_charted_by: Mapped[str] = mapped_column(String(36), nullable=False)
    waypoint_hits: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Run(Base):
    __tablename__ = "runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    player_id: Mapped[str] = mapped_column(ForeignKey("players.id"), nullable=False)
    week_key: Mapped[str] = mapped_column(String(16), nullable=False)
    banked_gold: Mapped[int] = mapped_column(Integer, default=0)
    islands_charted: Mapped[int] = mapped_column(Integer, default=0)
    pvp_salvaged: Mapped[int] = mapped_column(Integer, default=0)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


def init_db() -> None:
    if ENGINE is None:
        configure_engine()
    Base.metadata.create_all(ENGINE)
    if ENGINE is not None and ENGINE.dialect.name == "postgresql":
        with ENGINE.begin() as conn:
            conn.execute(text("ALTER TABLE seasons ALTER COLUMN seed TYPE BIGINT"))


def get_session():
    if SessionLocal is None:
        configure_engine()
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
