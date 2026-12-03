"""Fitness calculations: VO2 max estimates, running efficiency, training load focus, aerobic training status.

Ports of the removed browser module site/js/analysis.js (vo2Points, vo2Summary, runEfficiency, loadFocus, trainingStatus). Pure functions of a Ctx.
Reason / detail strings are kept word for word, so the dashboard text does not change. All values are SI (metres,
seconds, bpm); the browser formats them for the owner's unit system.
"""
from __future__ import annotations

from calc_config import FOCUS_TARGETS, TS, VO
from calc_util import (act_date, act_time, avg, days_before, f, in_window, is_real_run, is_strength, is_swim, judge,
                       median, nz, num, r)


def _pool_of(a):
    return round(a["poolLength"] / 100) if f(a.get("poolLength")) > 0 else 0


def vo2_points(ctx, kind: str) -> list[dict]:
    """One estimate per eligible run (kind='run') or swim (kind='swim'), oldest first."""
    rhr = {d["date"]: d.get("rhr") for d in ctx.days}
    zones = ctx.data.get("hrZones") or []
    zone = next((z for z in zones if z.get("sport") == "RUNNING"), None) or (zones[0] if zones else {})
    run_max = f(zone.get("maxHeartRateUsed"), 194)
    zone_rest = f(zone.get("restingHeartRateUsed"), 48)
    usual_swolf: dict[int, float] = {}
    if kind == "swim":
        by: dict[int, list] = {}
        for a in ctx.acts:
            if is_swim(a) and f(a.get("averageSwolf")) > 0:
                by.setdefault(_pool_of(a), []).append(a["averageSwolf"])
        usual_swolf = {k: median(v) for k, v in by.items()}
    out = []
    for a in ctx.acts:
        if not a.get("averageHR"):
            continue
        rest = rhr.get(act_date(a))
        rest = rest if nz(rest) else zone_rest
        if kind == "run" and is_real_run(a):
            v = f(a.get("avgGradeAdjustedSpeed")) or a.get("averageSpeed")
            if not nz(v):
                continue
            denom = run_max - rest
            if denom <= 0:
                continue
            hrr = (a["averageHR"] - rest) / denom
            if not (f(a.get("duration")) >= VO["runMinSec"]) or a["distance"] < VO["runMinDist"] \
                    or not v >= VO["runMinSpeed"] or hrr < VO["hrrLo"] or hrr > VO["hrrHi"]:
                continue
            out.append({"date": act_date(a), "value": (12 * v) / hrr + 3.5 + VO["runOffset"],
                        "long": a["duration"] > VO["longRunMin"] * 60, "pool": 0,
                        "activity_id": a.get("activityId"), "distance_m": a["distance"],
                        "speed_mps": a.get("averageSpeed"), "avg_hr": a["averageHR"]})
        elif kind == "swim" and is_swim(a):
            secs = f(a.get("movingDuration")) or f(a.get("duration"))
            denom = VO["swimHrMax"] - rest
            if not secs > 0 or denom <= 0 or f(a.get("distance")) < VO["swimMinDist"]:
                continue
            hrr = (a["averageHR"] - rest) / denom
            if hrr < VO["swimHrrLo"] or hrr > VO["swimHrrHi"]:
                continue
            pool = _pool_of(a)
            usual = usual_swolf.get(pool)
            if f(a.get("averageSwolf")) > 0 and usual and a["averageSwolf"] > usual * VO["swimTechSwolf"]:
                continue  # drill / technique session
            out.append({"date": act_date(a), "value": (VO["swimScale"] * (a["distance"] / secs)) / hrr, "long": False,
                        "pool": pool, "activity_id": a.get("activityId"), "distance_m": a["distance"],
                        "speed_mps": a.get("averageSpeed"), "avg_hr": a["averageHR"]})
    return sorted(out, key=lambda p: p["date"])


def _trend(now, before):
    return {"now": now, "before": before, "diff": now - before, "verdict": judge(now, before, VO["tol"])}


def vo2_summary(ctx, kind: str, day: str) -> dict:
    """Current value (median of the last 6 weeks) and trend (last 4 weeks against the 4 before)."""
    def age(p):
        return days_before(day, p["date"])

    allp = [p for p in vo2_points(ctx, kind) if age(p) >= 0]
    pts, pool = allp, None
    if kind == "swim" and allp:
        pool = allp[-1]["pool"]
        pts = [p for p in allp if p["pool"] == pool]  # like with like

    def pick(lo, hi):
        w = [p for p in pts if lo <= age(p) < hi]
        steady = [p for p in w if not p["long"]]
        return steady if len(steady) >= VO["minN"] else w

    res = {"kind": kind, "all": allp, "pts": pts, "pool": pool, "value": None, "date": None, "stale": False, "trend": None}
    cur = pick(0, VO["currentDays"])
    if len(cur) >= VO["minN"]:
        res["value"], res["date"] = median([p["value"] for p in cur]), cur[-1]["date"]
    elif pts:
        res["value"], res["date"], res["stale"] = pts[-1]["value"], pts[-1]["date"], True
    c, pr = pick(0, 28), pick(28, 56)
    if len(c) >= VO["minN"] and len(pr) >= VO["minN"]:
        res["trend"] = _trend(median([p["value"] for p in c]), median([p["value"] for p in pr]))
    return res


def run_efficiency(ctx, day: str) -> dict:
    """Metres per heartbeat (average speed x 60 / average heart rate) per run, with value and trend."""
    allp = []
    for a in ctx.acts:
        if is_real_run(a) and f(a.get("averageHR")) > 0 and f(a.get("averageSpeed")) > 0 \
                and f(a.get("duration")) >= VO["runMinSec"] and a["distance"] >= VO["runMinDist"]:
            allp.append({"date": act_date(a), "value": (a["averageSpeed"] * 60) / a["averageHR"],
                         "activity_id": a.get("activityId"), "distance_m": a["distance"],
                         "speed_mps": a["averageSpeed"], "avg_hr": a["averageHR"]})
    allp = [p for p in sorted(allp, key=lambda p: p["date"]) if days_before(day, p["date"]) >= 0]

    def pick(lo, hi):
        return [p["value"] for p in allp if lo <= days_before(day, p["date"]) < hi]

    res = {"all": allp, "value": None, "date": None, "stale": False, "trend": None}
    cur = pick(0, VO["currentDays"])
    if len(cur) >= VO["minN"]:
        res["value"], res["date"] = median(cur), allp[-1]["date"]
    elif allp:
        res["value"], res["date"], res["stale"] = allp[-1]["value"], allp[-1]["date"], True
    c, pr = pick(0, 28), pick(28, 56)
    if len(c) >= VO["minN"] and len(pr) >= VO["minN"]:
        res["trend"] = _trend(median(c), median(pr))
    return res


def smooth(points: list[dict], n: int) -> list[dict]:
    """Add `line`: the median of the last n values (the chart line; single values swing a lot)."""
    return [{**p, "line": median([x["value"] for x in points[max(0, i - n + 1):i + 1]])} for i, p in enumerate(points)]


def load_focus(ctx, day: str) -> dict:
    """Splits 28 days of load into low aerobic, high aerobic and anaerobic."""
    out = {"low": 0.0, "high": 0.0, "an": 0.0}
    for a in ctx.acts:
        age = days_before(day, act_date(a))
        L = a.get("activityTrainingLoad")
        if is_strength(a) or age < 0 or age >= 28 or not nz(L):
            continue
        ae, an = f(a.get("aerobicTrainingEffect")), f(a.get("anaerobicTrainingEffect"))
        an_share = (TS["anaerobicWeight"] * an) / (ae + an) if an >= TS["anaerobicMinTE"] and ae + an > 0 else 0
        z = [f(a.get(f"hrTimeInZone_{i}")) for i in range(1, 6)]
        zt = sum(z)
        low_share = (z[0] + z[1]) / zt if zt else 0.5
        out["an"] += L * an_share
        out["low"] += L * (1 - an_share) * low_share
        out["high"] += L * (1 - an_share) * (1 - low_share)
    out["total"] = out["low"] + out["high"] + out["an"]
    return out


def _load_summary(ctx, day):
    acts = [a for a in ctx.acts if days_before(day, act_date(a)) >= 0 and not is_strength(a)]  # cardio only
    days = [d for d in ctx.days if days_before(day, d["date"]) >= 0]

    def load_sum(lo, hi):
        return sum(f(a.get("activityTrainingLoad")) for a in in_window(day, acts, act_date, lo, hi))

    load7, chronic = load_sum(0, 7), load_sum(0, 28) / 4
    ratio = load7 / chronic if chronic > 0 else None
    prev_ratio = load_sum(7, 14) / chronic if chronic > 0 else None
    workouts = len(in_window(day, acts, act_date, 0, 28))

    def all_load(lo, hi):
        return sum(f(a.get("activityTrainingLoad")) for a in ctx.acts if lo <= days_before(day, act_date(a)) < hi)

    return dict(acts=acts, days=days, load7=load7, chronic=chronic, ratio=ratio, prevRatio=prev_ratio, workouts=workouts,
                totalLoad7=all_load(0, 7), totalChronic=all_load(0, 28) / 4)


def _add_signals(ctx, res, day, L):
    def add(key, label, weight, verdict, detail):
        res["signals"].append({"key": key, "label": label, "weight": weight, "verdict": verdict, "detail": detail})

    acts, days = L["acts"], L["days"]
    swims = [a for a in acts if is_swim(a) and f(a.get("distance")) >= TS["swimMinDist"] and a.get("averageHR")
             and (a.get("movingDuration") or a.get("duration"))]

    def swim_win(val):
        cur = [val(a) for a in in_window(day, swims, act_date, 0, 28)]
        prev = [val(a) for a in in_window(day, swims, act_date, 28, 56)]
        if len([x for x in cur if nz(x)]) >= TS["swimMinN"] and len([x for x in prev if nz(x)]) >= TS["swimMinN"]:
            return median(cur), median(prev)
        return None

    sv = vo2_summary(ctx, "swim", day)
    if sv["trend"]:
        t = sv["trend"]
        add("swimVo2", "Swim VO2 max", 2, t["verdict"],
            f"{num(t['now'], 1)} now vs {num(t['before'], 1)} before" + (f" ({sv['pool']} m pool)" if sv["pool"] else ""))
    # SWOLF depends on pool length (50 m pools read about double 25 m pools), so scale it to a 25 m pool.
    sw = swim_win(lambda a: a["averageSwolf"] / (a["poolLength"] / 100 / 25)
                  if f(a.get("averageSwolf")) > 0 and f(a.get("poolLength")) > 0 else None)
    if sw:
        add("swolf", "SWOLF (per 25 m)", 1, judge(sw[0], sw[1], TS["swimTol"], lower_is_better=True),
            f"{num(sw[0], 1)} now vs {num(sw[1], 1)} before (lower is better)")

    def rhr_avg(lo, hi):
        return avg([d.get("rhr") for d in in_window(day, days, lambda d: d["date"], lo, hi)])

    rhr_now, rhr_prev = rhr_avg(0, 14), rhr_avg(14, 56)
    rhr_count = len([d for d in in_window(day, days, lambda d: d["date"], 0, 14) if nz(d.get("rhr"))])
    if nz(rhr_now) and nz(rhr_prev) and rhr_count >= 7:
        add("rhr", "Resting heart rate", 1, judge(rhr_now, rhr_prev, TS["rhrTol"], relative=False, lower_is_better=True),
            f"{num(rhr_now, 1)} bpm now vs {num(rhr_prev, 1)} before")

    def hrv_avg(lo, hi):
        return avg([(d.get("hrv") or {}).get("avg") for d in in_window(day, days, lambda d: d["date"], lo, hi)])

    hrv_now, hrv_prev = hrv_avg(0, 7), hrv_avg(7, 49)
    latest = next((d["hrv"] for d in reversed(days) if d.get("hrv")), None)
    hrv_low = bool(latest) and (str(latest.get("status") or "").startswith(("LOW", "POOR"))
                                or (nz(latest.get("weekly")) and nz(latest.get("low")) and latest["weekly"] < latest["low"]))
    if nz(hrv_now) and nz(hrv_prev):
        v = "down" if hrv_low else judge(hrv_now, hrv_prev, TS["hrvTol"])
        add("hrv", "HRV", 1, v, f"{num(hrv_now)} ms (7-day) vs {num(hrv_prev)} before" + (", below your normal range" if hrv_low else ""))

    rv = vo2_summary(ctx, "run", day)
    if rv["trend"]:
        add("runVo2", "Running VO2 max", 1, rv["trend"]["verdict"], f"{num(rv['trend']['now'], 1)} now vs {num(rv['trend']['before'], 1)} before")
    return {"rhrNow": rhr_now, "rhrPrev": rhr_prev, "hrvLow": hrv_low}


def fitness_trend(signals):
    """Weighted vote: improving +weight, declining -weight. Needs at least two signals."""
    if len(signals) < 2:
        return None
    W = sum(s["weight"] for s in signals)
    score = sum(s["weight"] * (1 if s["verdict"] == "up" else -1 if s["verdict"] == "down" else 0) for s in signals) / W
    return "up" if score > TS["trendCut"] else "down" if score < -TS["trendCut"] else "flat"


def _classify(res, L, rec):
    def set_(key, label, tone, reason):
        res.update(key=key, label=label, tone=tone, reason=reason)

    ratio, prev_ratio = L["ratio"], L["prevRatio"]
    trend_text = {"up": "your fitness signals are improving", "down": "your fitness signals are slipping",
                  "flat": "your fitness signals are steady"}.get(res["trend"], "")
    rhr_rose = nz(rec["rhrNow"]) and nz(rec["rhrPrev"]) and rec["rhrNow"] - rec["rhrPrev"] >= TS["rhrRise"]
    hrv_low = rec["hrvLow"]
    enough = len(L["days"]) >= TS["minDays"] and L["workouts"] >= TS["minWorkouts"] and ratio is not None
    if not enough:
        set_("none", "No status", "", f"Needs at least {TS['minDays']} days of data and {TS['minWorkouts']} workouts in the last 4 weeks.")
    elif ratio > TS["over"] or (ratio > TS["overStressed"] and (hrv_low or rhr_rose)):
        set_("overreaching", "Overreaching", "critical",
             f"This week's load is {num(ratio, 2)}× your 4-week average" + (", and your recovery markers are strained" if hrv_low or rhr_rose else "") + ". Ease off for a few days.")
    elif ratio < TS["detrain"] or (ratio < TS["recovery"] and prev_ratio is not None and prev_ratio < TS["recovery"]):
        set_("detraining", "Detraining", "warning", f"Load has been well below your usual for a while ({num(ratio, 2)}× your 4-week average). Fitness starts to fade.")
    elif ratio < TS["recovery"]:
        set_("recovery", "Recovery", "", f"A lighter week ({num(ratio, 2)}× your 4-week average). Your body can absorb the recent training.")
    elif res["trend"] is None:
        set_("none", "No status", "", "Not enough fitness data (swims, resting HR, HRV) to judge your trend yet.")
    elif res["trend"] == "down":
        set_("unproductive", "Unproductive", "warning", f"Load is normal ({num(ratio, 2)}×) but {trend_text}. Check your sleep and recovery.")
    elif res["trend"] == "up" and ratio <= TS["peakMax"] and not hrv_low:
        set_("peaking", "Peaking", "good", f"Load is easy to moderate ({num(ratio, 2)}×) and {trend_text}. A good time for a hard effort.")
    elif res["trend"] == "up" and ratio >= TS["productiveMin"]:
        set_("productive", "Productive", "good", f"Load is solid ({num(ratio, 2)}×) and {trend_text}. Keep the current plan.")
    else:
        set_("maintaining", "Maintaining", "", f"Load is in your normal range ({num(ratio, 2)}×) and {trend_text}.")


def training_status(ctx, day: str) -> dict:
    L = _load_summary(ctx, day)
    res = {"day": day, "load7": L["load7"], "chronic": L["chronic"], "ratio": L["ratio"], "workouts": L["workouts"],
           "signals": [], "trend": None, "focus": load_focus(ctx, day), "totalLoad7": L["totalLoad7"],
           "totalChronic": L["totalChronic"]}
    rec = _add_signals(ctx, res, day, L)
    res["trend"] = fitness_trend(res["signals"])
    _classify(res, L, rec)
    return res


def focus_rows(focus: dict) -> list[dict]:
    """The three load-focus parts with their share and where it sits against the usual range."""
    total = focus["total"]
    out = []
    for key, label, lo, hi in FOCUS_TARGETS:
        share = focus[key] / total if total > 0 else None
        where = None if share is None else "below" if share < lo else "above" if share > hi else "within"
        out.append({"key": {"an": "anaerobic"}.get(key, key), "label": label, "load": r(focus[key], 1), "share": r(share, 3),
                    "usual_low": lo, "usual_high": hi, "position": where})
    return out
