"""Builds the `summary` block of data.json: every number the dashboard shows that is worked out from the raw data.

    summary = summarise(data)            # pure: no network, no files, never changes `data`

The schema is documented field by field in docs/DATA.md. Rules:
  * Units are SI (metres, seconds, kg, m/s, bpm); the browser formats them for the owner's unit system.
  * Dates are 'YYYY-MM-DD'. Missing values are None, never NaN. Numbers are rounded for output.
  * One section failing (a bug, or odd data) makes only that section None and adds its name and the error TYPE to
    summary['errors']; the rest still works. No health data is ever put in an error message.
"""
from __future__ import annotations

import math
from datetime import datetime
from zoneinfo import ZoneInfo

import calc_fitness as fit
import calc_marks as mk
import calc_monthly as mo
import calc_recovery as rec
import calc_sleep as slp
import calc_strength as st
from calc_config import FOCUS_TARGETS, GROUPS, HV, VO
from calc_util import (Ctx, act_date, act_time, add_days, days_before, f, has_day_data, is_ride, is_strength, is_swim,
                       kind_of, monday_of, nz, ordinal, r)

SCHEMA_VERSION = 1
RECOVERY_DAYS = 30   # how many past days get their own recovery facts (for the Today day picker)
WEEKS = 53           # weeks of history in the weekly tables


def clean(x):
    """Make a structure JSON-safe: NaN / infinity become None, tuples become lists."""
    if isinstance(x, dict):
        return {k: clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [clean(v) for v in x]
    if isinstance(x, float) and (math.isnan(x) or math.isinf(x)):
        return None
    return x


def _ctx(data: dict, today: str | None) -> Ctx:
    try:
        tz = ZoneInfo(data.get("timezone") or "UTC")
    except Exception:
        tz = ZoneInfo("UTC")
    days = sorted((d for d in data.get("days") or [] if isinstance(d, dict) and d.get("date")), key=lambda d: d["date"])
    acts = [a for a in data.get("activities") or [] if isinstance(a, dict) and a.get("startTimeLocal")]
    hv = data.get("hevy") if isinstance(data.get("hevy"), dict) and data["hevy"].get("workouts") is not None else None
    today = today or datetime.now(tz).date().isoformat()
    latest = next((d["date"] for d in reversed(days) if has_day_data(d)), days[-1]["date"] if days else None)
    ctx = Ctx(data=data, days=days, acts=acts, hevy=hv, tz=tz, today=today, day=latest)
    st.link_hevy(ctx)
    return ctx


# ---------------------------------------------------------------------------------------------------------------------
def _trend_out(t, digits):
    return None if not t else {"now": r(t["now"], digits), "before": r(t["before"], digits), "diff": r(t["diff"], digits), "verdict": t["verdict"]}


def _point_out(p, digits=2):
    return {"date": p["date"], "value": r(p["value"], digits), "line": r(p.get("line"), digits), "long_run": p.get("long", False),
            "pool_m": p.get("pool", 0), "activity_id": p.get("activity_id"), "distance_m": r(p.get("distance_m"), 0),
            "speed_mps": r(p.get("speed_mps"), 3), "avg_hr": r(p.get("avg_hr"), 0)}


def _vo2_run(ctx):
    s = fit.vo2_summary(ctx, "run", ctx.day)
    pts = fit.smooth(s["all"], VO["smoothRun"])
    return {"value": r(s["value"], 1), "as_of": s["date"], "stale": s["stale"], "trend": _trend_out(s["trend"], 2),
            "points": [_point_out(p) for p in pts]}


def _vo2_swim(ctx):
    s = fit.vo2_summary(ctx, "swim", ctx.day)
    by: dict = {}
    for p in s["all"]:
        by.setdefault(p["pool"], []).append(p)
    pts = sorted((q for lst in by.values() for q in fit.smooth(lst, VO["smoothSwim"])), key=lambda p: p["date"])
    return {"value": r(s["value"], 1), "as_of": s["date"], "stale": s["stale"], "pool_m": s["pool"], "trend": _trend_out(s["trend"], 2),
            "points": [_point_out(p) for p in pts]}


def _run_efficiency(ctx):
    s = fit.run_efficiency(ctx, ctx.day)
    pts = fit.smooth(s["all"], VO["smoothRun"])
    return {"value": r(s["value"], 3), "as_of": s["date"], "stale": s["stale"], "trend": _trend_out(s["trend"], 3),
            "points": [_point_out(p, 3) for p in pts]}


def _swim_last(ctx):
    swims = [a for a in ctx.acts if is_swim(a) and f(a.get("averageSpeed")) > 0]
    if not swims:
        return None
    a = max(swims, key=lambda x: x["startTimeLocal"])
    return {"date": act_date(a), "activity_id": a.get("activityId"), "pace_100m_s": r(100 / a["averageSpeed"], 1),
            "swolf": r(a.get("averageSwolf"), 0) if f(a.get("averageSwolf")) else None, "distance_m": r(a.get("distance"), 0)}


def _fitness_age(ctx):
    fa = ctx.data.get("fitnessAge")
    if not isinstance(fa, dict) or not nz(fa.get("fitnessAge")):
        return None
    comp = fa.get("components") or {}
    val = lambda k: (comp.get(k) or {}).get("value") if isinstance(comp.get(k), dict) else None  # noqa: E731
    chrono = fa.get("chronologicalAge")
    return {"fitness_age": r(fa["fitnessAge"], 1), "actual_age": r(chrono, 0) if nz(chrono) else None,
            "years_younger": r(chrono - fa["fitnessAge"], 1) if nz(chrono) else None,
            "previous": r(fa.get("previousFitnessAge"), 1) if nz(fa.get("previousFitnessAge")) else None,
            "vigorous_days_per_week": r(val("vigorousDaysAvg"), 1), "vigorous_minutes_per_week": r(val("vigorousMinutesAvg"), 0),
            "resting_hr": r(val("rhr"), 0), "bmi": r(val("bmi"), 1),
            "bmi_target": r((comp.get("bmi") or {}).get("targetValue"), 1) if isinstance(comp.get("bmi"), dict) else None}


def _weight(ctx):
    rows = [d for d in ctx.days if nz(d.get("weightKg")) and d["weightKg"] > 0]
    if not rows:
        return None
    last = rows[-1]

    def change(n):
        win = [d for d in rows if 0 <= days_before(last["date"], d["date"]) <= n]
        return r(last["weightKg"] - win[0]["weightKg"], 2) if len(win) > 1 else None

    return {"latest_kg": r(last["weightKg"], 2), "date": last["date"], "change_30d_kg": change(30), "change_90d_kg": change(90),
            "readings": len(rows)}


def _fitness(ctx):
    return {"vo2_run": _vo2_run(ctx), "vo2_swim": _vo2_swim(ctx), "run_efficiency": _run_efficiency(ctx),
            "last_swim": _swim_last(ctx), "fitness_age": _fitness_age(ctx), "weight": _weight(ctx)}


# ---------------------------------------------------------------------------------------------------------------------
def _bucket(acts):
    by: dict = {}
    for a in acts:
        t = by.setdefault(a.get("type") or "other", {"workouts": 0, "seconds": 0, "distance_m": 0, "load": 0})
        t["workouts"] += 1
        t["seconds"] += act_time(a)
        t["distance_m"] += f(a.get("distance"))
        t["load"] += f(a.get("activityTrainingLoad"))
    return {"workouts": len(acts), "seconds": r(sum(act_time(a) for a in acts), 0),
            "distance_m": r(sum(f(a.get("distance")) for a in acts), 0), "load": r(sum(f(a.get("activityTrainingLoad")) for a in acts), 1),
            "by_type": {k: {"workouts": v["workouts"], "seconds": r(v["seconds"], 0), "distance_m": r(v["distance_m"], 0), "load": r(v["load"], 1)}
                        for k, v in by.items()}}


def _weeks(ctx):
    mon = monday_of(ctx.today)
    out = []
    for k in range(WEEKS - 1, -1, -1):
        s = add_days(mon, -7 * k)
        e = add_days(s, 7)
        out.append({"week_start": s, **_bucket([a for a in ctx.acts if s <= act_date(a) < e])})
    return out


def _activity_stat(ctx, a):
    kind = kind_of(a)
    speed = a.get("averageSpeed") if f(a.get("averageSpeed")) > 0 else None
    dist = a.get("distance") if f(a.get("distance")) > 0 else None
    w = ctx.link.get(a.get("activityId"))
    hs = st.hevy_stats(w) if w else None
    return {
        "kind": kind, "time_s": r(act_time(a), 0), "distance_m": r(dist, 0), "avg_hr": r(a.get("averageHR"), 0) if f(a.get("averageHR")) else None,
        "pace_s_per_km": r(1000 / speed, 1) if speed and dist and not is_swim(a) and not is_ride(a) else None,
        "speed_kmh": r(speed * 3.6, 2) if speed and dist and is_ride(a) else None,
        "swim_pace_100m_s": r(100 / speed, 1) if speed and is_swim(a) else None,
        "swolf": r(a.get("averageSwolf"), 0) if f(a.get("averageSwolf")) else None,
        "load": r(a.get("activityTrainingLoad"), 1) if nz(a.get("activityTrainingLoad")) else None,
        "aerobic_effect": r(a.get("aerobicTrainingEffect"), 1) if nz(a.get("aerobicTrainingEffect")) else None,
        "hevy": None if not hs else {"workout_id": w["id"], "exercises": hs["exercises"], "hard_sets": hs["sets"],
                                     "volume_kg": r(hs["volume"], 0), "gym_load": r(st.hevy_load(w), 0)},
    }


def _activities(ctx):
    mon = monday_of(ctx.today)
    return {
        "stats": {str(a.get("activityId")): _activity_stat(ctx, a) for a in ctx.acts if a.get("activityId") is not None},
        "this_week": _bucket([a for a in ctx.acts if mon <= act_date(a) < add_days(mon, 7)]),
        "last_week": _bucket([a for a in ctx.acts if add_days(mon, -7) <= act_date(a) < mon]),
        "last_28_days": _bucket([a for a in ctx.acts if add_days(ctx.today, -27) <= act_date(a) <= ctx.today]),
        "weeks": _weeks(ctx),
    }


def _training(ctx):
    ts = fit.training_status(ctx, ctx.day)
    by_type: dict = {}
    for a in ctx.acts:
        g = days_before(ctx.day, act_date(a))
        if not is_strength(a) and 0 <= g < 28:
            by_type[a.get("type") or "other"] = by_type.get(a.get("type") or "other", 0) + f(a.get("activityTrainingLoad"))
    focus = ts["focus"]
    return {
        "as_of": ts["day"],
        "status": {"key": ts["key"], "label": ts["label"], "tone": ts["tone"], "reason": ts["reason"], "fitness_trend": ts["trend"],
                   "workouts_28d": ts["workouts"], "signals": [dict(s) for s in ts["signals"]]},
        "load": {"ratio": r(ts["ratio"], 2), "cardio_7d": r(ts["load7"], 1), "cardio_weekly_avg_28d": r(ts["chronic"], 1),
                 "total_7d": r(ts["totalLoad7"], 1), "total_weekly_avg_28d": r(ts["totalChronic"], 1)},
        "focus_28d": {"total": r(focus["total"], 1), "parts": fit.focus_rows(focus)},
        "cardio_load_by_type_28d": {k: r(v, 1) for k, v in sorted(by_type.items(), key=lambda kv: -kv[1]) if v > 0},
    }


def _strength(ctx):
    if not ctx.hevy:
        return None
    day, mon = ctx.day, monday_of(ctx.today)
    g = st.gym_status(ctx, day)
    by_act = {w["id"]: aid for aid, w in ctx.link.items()}
    ev = st.strength_events(ctx)
    wk = [e for e in ev if e["date"] >= mon and e["w"]]
    wk_stats = [st.hevy_stats(e["w"]) for e in wk]
    cut = add_days(ctx.today, -27)
    muscles: dict = {}
    groups = {k: 0 for k, _ in GROUPS}
    for w in ctx.hevy["workouts"]:
        if ctx.hevy_date(w) >= cut:
            for m, v in st.muscle_sets(ctx, w).items():
                muscles[m] = muscles.get(m, 0) + v
            for k, v in st.group_sets(ctx, w).items():
                groups[k] += v
    return {
        "gym_status": {"key": g["key"], "label": g["label"], "tone": g["tone"], "reason": g["reason"], "fitness_trend": g["trend"],
                       "ratio": r(g["ratio"], 2), "load_7d": r(g["load7"], 1), "weekly_avg_28d": r(g["chronic"], 1), "sessions_28d": g["sessions"],
                       "signals": [dict(s) for s in g["signals"]],
                       "lifts": [{"name": c["name"], "e1rm_now_kg": r(c["cur"], 1), "e1rm_before_kg": r(c["prev"], 1)} for c in g["lifts"] or []]},
        "this_week": {"sessions": len(wk), "hard_sets": sum(s["sets"] for s in wk_stats), "volume_kg": r(sum(s["volume"] for s in wk_stats), 0)},
        "freshness": st.freshness(ctx, day),
        "muscle_sets_28d": {"groups": {k: r(v, 1) for k, v in groups.items()}, "muscles": {k: r(v, 1) for k, v in sorted(muscles.items(), key=lambda kv: -kv[1])}},
        "lifts": [{"key": l["key"], "name": l["name"],
                   "points": [{"date": p["date"], "e1rm_kg": r(p["e1rm"], 1), "kg": p["kg"], "reps": p["reps"]} for p in l["points"]]}
                  for l in st.lift_history(ctx)],
        "records": [{"name": p["name"], "date": p["date"], "kg": p["kg"], "reps": p["reps"], "e1rm_kg": r(p["e1rm"], 1)} for p in st.recent_prs(ctx)],
        "after_lifting": st.strength_swim_link(ctx),
        "workouts": [{"id": w["id"], "date": ctx.hevy_date(w), "title": w.get("title"), "activity_id": by_act.get(w["id"]),
                      "exercises": (s := st.hevy_stats(w))["exercises"], "hard_sets": s["sets"], "volume_kg": r(s["volume"], 0),
                      "gym_load": r(st.hevy_load(w), 0)} for w in sorted(ctx.hevy["workouts"], key=lambda w: w["start"], reverse=True)],
        "events": [{"date": e["date"], "load": r(e["load"], 1), "activity_id": e["a"].get("activityId") if e["a"] else None,
                    "workout_id": e["w"]["id"] if e["w"] else None} for e in ev],
    }


def _recovery(ctx):
    return rec.recovery_for(ctx, ctx.day)


def _recovery_days(ctx):
    dates = [d["date"] for d in ctx.days if has_day_data(d)][-RECOVERY_DAYS:]
    return [rec.recovery_for(ctx, d) for d in dates]


def _chart_marks(ctx):
    return mk.chart_marks(ctx)


def _sleep_consistency(ctx):
    return slp.sleep_consistency(ctx)


def summarise(data: dict, today: str | None = None) -> dict:
    """The derived block for data.json. `today` (YYYY-MM-DD) is the local calendar day; default: now in the data's time zone."""
    ctx = _ctx(data, today)
    errors: list[str] = []
    out: dict = {"version": SCHEMA_VERSION, "as_of": ctx.day, "today": ctx.today}
    if ctx.day is None:  # no days at all: nothing to say
        out.update(recovery=None, recovery_days=[], chart_marks=[], sleep_consistency=None, training=None, fitness=None, activities=None, strength=None, monthly=None, errors=errors)
        return clean(out)
    for name, fn in (("recovery", _recovery), ("recovery_days", _recovery_days), ("chart_marks", _chart_marks), ("sleep_consistency", _sleep_consistency), ("training", _training), ("fitness", _fitness),
                     ("activities", _activities), ("strength", _strength), ("monthly", mo.monthly)):
        try:
            out[name] = fn(ctx)
        except Exception as e:  # one broken section must not take the others down; the error TYPE only, never data
            out[name] = [] if name in ("recovery_days", "chart_marks") else None
            errors.append(f"{name}: {type(e).__name__}")
    out["errors"] = errors
    return clean(out)
