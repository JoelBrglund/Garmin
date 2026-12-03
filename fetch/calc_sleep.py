"""Sleep consistency: how much bedtime and wake time move from night to night.

Garmin's sleep start / end are 'local' timestamps (ms; read them as UTC to get the wall clock, as the app does). Bedtime is
minutes since local midnight, and a bedtime before noon counts as after midnight (00:30 = 1470), so 23:00 to 00:30 is a
90 minute gap, not 22 hours. Wake time is minutes since midnight as is. Pure functions; anything missing is None.
"""
from __future__ import annotations

from calc_config import SC
from calc_util import add_days, days_before, median, nz, r, sd_pop

# (level, bedtime spread must be below this many minutes). First match wins; the last has no limit.
LEVELS = (("steady", SC["steadyBelow"]), ("mixed", SC["mixedUpTo"] + 1), ("irregular", None))


def level_for(spread):
    if spread is None:
        return None
    return next(lv for lv, lim in LEVELS if lim is None or spread < lim)


def night_times(day: dict):
    """(bedtime, wake) in minutes for one day row; either is None when missing."""
    s = day.get("sleep") or {}

    def mins(ms):
        return int(ms // 60000) % 1440 if nz(ms) else None

    bed, wake = mins(s.get("start")), mins(s.get("end"))
    if bed is not None and bed < SC["afterMidnightBefore"]:
        bed += 1440
    return bed, wake


def _window(nights):
    out = {"nights": len(nights), "bed_spread": None, "wake_spread": None, "bed_median": None, "wake_median": None,
           "level": None, "reason": None}
    if len(nights) < SC["minNights"]:
        out["reason"] = f"Needs {SC['minNights']} nights with sleep times."
        return out
    bed, wake = [x["bed"] for x in nights], [x["wake"] for x in nights]
    out.update(bed_spread=r(sd_pop(bed), 0), wake_spread=r(sd_pop(wake), 0), bed_median=r(median(bed), 0),
               wake_median=r(median(wake), 0))
    out["level"] = level_for(out["bed_spread"])
    return out


def sleep_consistency(ctx):
    """{as_of, nights: [{date, bed, wake}] (last 30 days, oldest first), last_14, last_30}; bed 1470 = 00:30."""
    end = ctx.day
    if end is None:
        return None
    rows = [d for d in ctx.days if 0 <= days_before(end, d["date"]) < max(SC["windows"])]
    nights = []
    for d in rows:
        bed, wake = night_times(d)
        if bed is not None and wake is not None:
            nights.append({"date": d["date"], "bed": bed, "wake": wake})
    out = {"as_of": end, "nights": nights}
    for n in SC["windows"]:
        start = add_days(end, -(n - 1))
        out[f"last_{n}"] = _window([x for x in nights if x["date"] >= start])
    return out
