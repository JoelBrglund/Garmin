"""The monthly summary: the last full calendar month against the one before it (see docs/DATA.md `monthly`).

Rules: averages are over days that have a value; markers (VO2 max, efficiency, weight) use the last reading of the month.
`better` says whether a rise is good (True), bad (False) or has no judgement (None); the browser colours by it.
"""
from __future__ import annotations

import calendar

import calc_fitness as fit
from calc_config import VO
from calc_util import act_date, act_time, avg, f, has_day_data, monday_of, nz, r

MIN_DAYS = 7
SPORTS = 3
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def month_before(key: str) -> str:
    y, m = int(key[:4]), int(key[5:7])
    return f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"


def _end(key: str) -> str:
    return f"{key}-{calendar.monthrange(int(key[:4]), int(key[5:7]))[1]:02d}"


def _cmp(key, label, unit, value, prev, digits, tol, better):
    """One reading: value, previous value and the change. direction is up, down or flat (None without both values)."""
    d = value - prev if nz(value) and nz(prev) else None
    return {"key": key, "label": label, "unit": unit, "value": r(value, digits), "previous": r(prev, digits), "delta": r(d, digits),
            "direction": None if d is None else "flat" if abs(d) < tol else "up" if d > 0 else "down", "better": better}


def _last_in(points, lo, hi):
    v = [p for p in points if lo <= p["date"] <= hi]
    return v[-1]["v"] if v else None


def _markers(ctx):
    out = {}
    s = fit.vo2_summary(ctx, "run", ctx.day)
    out["vo2_run"] = [{"date": p["date"], "v": p["line"]} for p in fit.smooth(s["all"], VO["smoothRun"])]
    s = fit.vo2_summary(ctx, "swim", ctx.day)
    by: dict = {}
    for p in s["all"]:
        by.setdefault(p["pool"], []).append(p)
    out["vo2_swim"] = sorted(({"date": p["date"], "v": p["line"]} for lst in by.values() for p in fit.smooth(lst, VO["smoothSwim"])), key=lambda p: p["date"])
    e = fit.run_efficiency(ctx, ctx.day)
    out["run_efficiency"] = [{"date": p["date"], "v": p["line"]} for p in fit.smooth(e["all"], VO["smoothRun"])]
    out["weight"] = [{"date": d["date"], "v": d["weightKg"]} for d in ctx.days if nz(d.get("weightKg")) and d["weightKg"] > 0]
    return out


def monthly(ctx) -> dict:
    """The block for the month before `ctx.today`. With fewer than 7 days of data it holds only a `reason`."""
    key = month_before(ctx.today[:7])
    pkey = month_before(key)
    lo, hi, plo, phi = f"{key}-01", _end(key), f"{pkey}-01", _end(pkey)
    n = int(hi[8:])
    out = {"month": key, "label": MONTHS[int(key[5:7]) - 1], "days_in_month": n}
    rows = [d for d in ctx.days if lo <= d["date"] <= hi and has_day_data(d)]
    out["days_with_data"] = len(rows)
    if len(rows) < MIN_DAYS:
        return {**out, "reason": f"Fewer than {MIN_DAYS} days with data"}
    prow = [d for d in ctx.days if plo <= d["date"] <= phi and has_day_data(d)]
    mine = [x for x in ctx.acts if lo <= act_date(x) <= hi]
    before = [x for x in ctx.acts if plo <= act_date(x) <= phi]
    has_prev = bool(prow or before)  # no previous month at all: every comparison stays empty

    def pair(k, label, unit, value, prev, digits, tol, better):
        return _cmp(k, label, unit, value, prev if has_prev else None, digits, tol, better)

    load = lambda xs: sum(f(x.get("activityTrainingLoad")) for x in xs)  # noqa: E731
    secs = lambda xs: sum(act_time(x) for x in xs)  # noqa: E731
    mean = lambda rs, fn: avg([fn(d) for d in rs])  # noqa: E731
    sleep = lambda d: (d.get("sleep") or {}).get("total")  # noqa: E731
    score = lambda d: (d.get("sleep") or {}).get("score")  # noqa: E731
    hrv = lambda d: (d.get("hrv") or {}).get("avg")  # noqa: E731
    rhr = lambda d: d.get("rhr")  # noqa: E731
    reads = [
        pair("workouts", "Workouts", "", len(mine), len(before), 0, 1, None),
        pair("time", "Training time", "s", secs(mine), secs(before), 0, 600, None),
        pair("load", "Training load", "", load(mine), load(before), 0, 10, None),
        pair("sleep", "Sleep", "s", mean(rows, sleep), mean(prow, sleep), 0, 300, True),
        pair("sleep_score", "Sleep score", "", mean(rows, score), mean(prow, score), 1, 1, True),
        pair("hrv", "HRV", "ms", mean(rows, hrv), mean(prow, hrv), 1, 1, True),
        pair("rhr", "Resting heart rate", "bpm", mean(rows, rhr), mean(prow, rhr), 1, 1, False),
    ]
    mk = _markers(ctx)
    for k, label, unit, digits, tol, better in (("vo2_run", "Running VO2 max", "", 1, 0.5, True), ("vo2_swim", "Swim fitness", "", 1, 0.5, True),
                                                ("run_efficiency", "Running efficiency", "m/beat", 3, 0.005, True), ("weight", "Weight", "kg", 1, 0.2, None)):
        v = _last_in(mk[k], lo, hi)
        if v is not None:  # only markers with a reading this month
            reads.append(pair(k, label, unit, v, _last_in(mk[k], "0000-00-00", phi), digits, tol, better))
    weeks: dict = {}
    sports: dict = {}
    for a in mine:
        w = weeks.setdefault(monday_of(act_date(a)), {"load": 0, "workouts": 0})
        w["load"] += f(a.get("activityTrainingLoad"))
        w["workouts"] += 1
        sports[a.get("type") or "other"] = sports.get(a.get("type") or "other", 0) + 1
    best = max(weeks.items(), key=lambda kv: kv[1]["load"], default=None)
    return {**out, "reason": None, "readings": reads,
            "sports": [{"type": k, "workouts": v} for k, v in sorted(sports.items(), key=lambda kv: (-kv[1], kv[0]))[:SPORTS]],
            "best_week": None if not best or best[1]["load"] <= 0 else {"week_start": best[0], "load": r(best[1]["load"], 0), "workouts": best[1]["workouts"]}}
