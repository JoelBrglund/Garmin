"""Chart marks: days worth a small tick on the HRV and resting heart rate charts.

Two kinds, both rare on purpose: "hard" (the day's own training load is well above your usual day) and "poor_sleep" (the
night ending that day was clearly short or scored low). Pure function of a Ctx; days without data get no mark.
"""
from __future__ import annotations

from collections import defaultdict

import calc_recovery as rec
from calc_config import CM
from calc_strength import load_events
from calc_util import add_days, nz


def chart_marks(ctx) -> list[dict]:
    """[{date, kind}] oldest first for the last CM['days'] day rows. A day can carry both kinds."""
    load = defaultdict(float)
    for e in load_events(ctx):
        load[e["date"]] += e["load"]
    out = []
    for d in ctx.days[-CM["days"]:]:
        day = d["date"]
        usual = sum(load[add_days(day, -k)] for k in range(1, 29)) / 28
        history = sum(1 for x in ctx.days if x["date"] < day)
        if history >= CM["minDays"] and usual > 0 and load[day] >= CM["hardTimes"] * usual:
            out.append({"date": day, "kind": "hard"})
        s = rec._sleep_fact([d])
        pct = s["duration_pct_of_need"]
        if s["score_status"] == "below range" or (nz(pct) and pct < CM["poorSleepPct"]):
            out.append({"date": day, "kind": "poor_sleep"})
    return out
