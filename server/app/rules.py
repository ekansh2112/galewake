"""Server-side upgrade and run plausibility rules."""

from __future__ import annotations

MAX_LEVEL = 5
COST_BASE = {"wing": 150, "vane": 160, "astrolabe": 250, "plating": 170}
MODULE_COLUMNS = {
    "wing": "wing_rigging_lv",
    "vane": "sun_vane_lv",
    "astrolabe": "astrolabe_lv",
    "plating": "copper_plating_lv",
}
WAYPOINT_BONUS = 15
MAX_PLAUSIBLE_HAUL = 12000
# A full bounty voyage can bank contracts, forts, relics, and night multipliers well above 200g.
MIN_VOYAGE_CEILING = 4800


def upgrade_cost(module: str, current_level: int) -> int | None:
    if module not in COST_BASE:
        return None
    level = max(1, min(MAX_LEVEL, current_level))
    if level >= MAX_LEVEL:
        return None
    if module == "plating":
        return COST_BASE[module] * (level + 1)
    return COST_BASE[module] * level


def plausible_haul(
    banked_gold: int,
    islands_charted: int,
    pvp_salvaged: int,
    contracts_completed: int = 0,
    forts_conquered: int = 0,
    relics_collected: int = 0,
    night_multiplier: float = 1.0,
) -> bool:
    if banked_gold < 0 or islands_charted < 0 or pvp_salvaged < 0:
        return False
    if contracts_completed < 0 or forts_conquered < 0 or relics_collected < 0:
        return False
    if islands_charted > 40 or contracts_completed > 12 or forts_conquered > 12:
        return False
    mult = max(1.0, min(2.0, float(night_multiplier or 1.0)))
    ceiling = (
        islands_charted * 700
        + pvp_salvaged * 90
        + contracts_completed * 900
        + forts_conquered * 950
        + relics_collected * 140
        + MIN_VOYAGE_CEILING
    )
    ceiling = int(ceiling * mult)
    return banked_gold <= min(MAX_PLAUSIBLE_HAUL, ceiling)
