"""ISO-week season helpers shared with the TypeScript client."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

VOYAGE_NAMES = [
    "Tradewind Crown",
    "Pearlwake Run",
    "Brass Horizon",
    "Monsoon Lantern",
    "Corsair Ember",
    "Sunlit Compass",
    "Galehaven Tide",
    "Observatory Watch",
]


def hash_string(value: str) -> int:
    h = 2166136261
    for char in value:
        h ^= ord(char)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def iso_week_parts(moment: datetime) -> tuple[int, int]:
    utc = moment.astimezone(timezone.utc)
    iso = utc.isocalendar()
    return iso.year, iso.week


def iso_week_start(year: int, week: int) -> datetime:
    jan4 = datetime(year, 1, 4, tzinfo=timezone.utc)
    monday = jan4 - timedelta(days=jan4.isoweekday() - 1) + timedelta(weeks=week - 1)
    return monday


def current_season(now: datetime | None = None) -> dict[str, object]:
    moment = now or datetime.now(timezone.utc)
    year, week = iso_week_parts(moment)
    week_key = f"{year}-W{week:02d}"
    starts = iso_week_start(year, week)
    ends = starts + timedelta(days=7)
    return {
        "week_key": week_key,
        "seed": hash_string(f"galewake:{week_key}"),
        "name": VOYAGE_NAMES[(week - 1) % len(VOYAGE_NAMES)],
        "voyage_number": week,
        "starts_at": starts.isoformat(),
        "ends_at": ends.isoformat(),
    }
