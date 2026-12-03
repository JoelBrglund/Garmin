"""Strength (Hevy) calculations: linking Hevy workouts to Garmin sessions, gym load, 1RM history, gym status.

Ports of the removed browser module site/js/hevy.js. Everything is skipped (returns None) when the data has no Hevy block. Weights are kg.
"""
from __future__ import annotations


from calc_config import GROUPS, GS, HV, MUSCLE_GROUP, TS
from calc_util import (act_date, add_days, avg, days_before, f, hevy_ms, in_window, is_strength, is_swim, judge, nz, num,
                       r)


def link_hevy(ctx) -> None:
    """Pair each Hevy workout with the Garmin strength session it overlaps in time (fills ctx.link / ctx.matched)."""
    ctx.link, ctx.matched = {}, set()
    if not ctx.hevy:
        return
    workouts = ctx.hevy.get("workouts") or []
    slack = HV["matchSlackMin"] * 60000
    for a in ctx.acts:
        if not is_strength(a):
            continue
        s = a.get("beginTimestamp")
        if not s:
            try:
                s = hevy_ms(str(a.get("startTimeGMT")).replace(" ", "T") + "Z")
            except ValueError:
                continue
        e = s + f(a.get("duration")) * 1000
        best, best_ov = None, 0
        for w in workouts:
            if w.get("id") in ctx.matched:
                continue
            try:
                ov = min(e + slack, hevy_ms(w["end"])) - max(s - slack, hevy_ms(w["start"]))
            except (KeyError, ValueError):
                continue
            if ov > best_ov:
                best, best_ov = w, ov
        if best:
            ctx.matched.add(best["id"])
            ctx.link[a.get("activityId")] = best


def _is_hard(s) -> bool:
    return (s.get("type") or "normal") in HV["hardTypes"] and (f(s.get("reps")) > 0 or f(s.get("kg")) > 0)


def hard_sets(ex) -> list:
    return [s for s in (ex.get("sets") or []) if _is_hard(s)]


def set_e1rm(s):
    kg, reps = f(s.get("kg")), f(s.get("reps"))
    return kg * (1 + reps / 30) if kg > 0 and 0 < reps <= HV["e1rmMaxReps"] else None


def hevy_stats(w) -> dict:
    sets = volume = exercises = 0
    for ex in w.get("exercises") or []:
        h = hard_sets(ex)
        if h:
            exercises += 1
        sets += len(h)
        volume += sum(f(s.get("kg")) * f(s.get("reps")) for s in h)
    return {"sets": sets, "volume": volume, "exercises": exercises}


def hevy_load(w) -> float:
    return hevy_stats(w)["sets"] * HV["loadPerSet"]


def eff_load(ctx, a) -> float:
    """Training load counted toward fatigue; lifting uses the Hevy gym load when higher (Garmin under-counts it)."""
    w = ctx.link.get(a.get("activityId"))
    return max(f(a.get("activityTrainingLoad")), hevy_load(w)) if w else f(a.get("activityTrainingLoad"))


def _template(ctx, ex):
    return ((ctx.hevy or {}).get("templates") or {}).get(ex.get("templateId")) or {}


def ex_name(ctx, ex) -> str:
    return _template(ctx, ex).get("title") or ex.get("title") or "Exercise"


def muscle_sets(ctx, w) -> dict:
    """Weighted hard sets per muscle (main muscle 1, helpers 0.5)."""
    out: dict[str, float] = {}
    for ex in w.get("exercises") or []:
        n = len(hard_sets(ex))
        t = ((ctx.hevy or {}).get("templates") or {}).get(ex.get("templateId"))
        if not n or not t:
            continue
        if t.get("primary"):
            out[t["primary"]] = out.get(t["primary"], 0) + n
        for m in t.get("secondary") or []:
            out[m] = out.get(m, 0) + n * 0.5
    return out


def group_sets(ctx, w) -> dict:
    g = {"push": 0, "pull": 0, "legs": 0, "core": 0}
    for m, v in muscle_sets(ctx, w).items():
        if m in MUSCLE_GROUP:
            g[MUSCLE_GROUP[m]] += v
    return g


def strength_events(ctx) -> list[dict]:
    """Everything that counts as lifting: Garmin strength sessions plus Hevy workouts the watch missed. Oldest first."""
    ev = [{"date": act_date(a), "load": eff_load(ctx, a), "a": a, "w": ctx.link.get(a.get("activityId"))}
          for a in ctx.acts if is_strength(a)]
    for w in (ctx.hevy or {}).get("workouts") or []:
        if w.get("id") not in ctx.matched:
            ev.append({"date": ctx.hevy_date(w), "load": hevy_load(w), "a": None, "w": w})
    return sorted(ev, key=lambda e: e["date"])


def load_events(ctx) -> list[dict]:
    """Everything that adds fatigue: cardio at Garmin's load, lifting at the fairer gym load."""
    key = "load_events"
    if key not in ctx.cache:
        ctx.cache[key] = [{"date": act_date(a), "load": eff_load(ctx, a)} for a in ctx.acts if not is_strength(a)] \
            + [{"date": e["date"], "load": e["load"]} for e in strength_events(ctx)]
    return ctx.cache[key]


def lift_history(ctx) -> list[dict]:
    """Best estimated 1RM (and heaviest set) per lift per session, oldest first."""
    out: dict = {}
    for w in sorted(ctx.hevy["workouts"], key=lambda w: w["start"]):
        for ex in w.get("exercises") or []:
            key = ex.get("templateId") or ex.get("title")
            best = top = None
            for s in hard_sets(ex):
                e = set_e1rm(s)
                if e and (not best or e > best["e1rm"]):
                    best = {"e1rm": e, "kg": s.get("kg"), "reps": s.get("reps")}
                if f(s.get("kg")) > 0 and (not top or s["kg"] > top["kg"]):
                    top = {"kg": s["kg"], "reps": s.get("reps")}
            if not best:
                continue
            out.setdefault(key, {"key": key, "name": ex_name(ctx, ex), "points": []})["points"].append(
                {"date": ctx.hevy_date(w), "e1rm": best["e1rm"], "kg": best["kg"], "reps": best["reps"], "top": top})
    return list(out.values())


def recent_prs(ctx, n=8) -> list[dict]:
    """A session whose estimated 1RM beat everything before it."""
    out = []
    for lift in lift_history(ctx):
        mx = 0
        for i, p in enumerate(lift["points"]):
            if i > 0 and p["e1rm"] > mx * 1.0001:
                out.append({"name": lift["name"], **p})
            mx = max(mx, p["e1rm"])
    return sorted(out, key=lambda p: p["date"], reverse=True)[:n]


def freshness(ctx, day: str) -> list[dict]:
    """Muscle groups worked hard recently; 'fresh' again after HV.freshDays."""
    last: dict[str, str] = {}
    for w in (ctx.hevy or {}).get("workouts") or []:
        d = ctx.hevy_date(w)
        if d > day:
            continue
        g = group_sets(ctx, w)
        for k, _ in GROUPS:
            if g[k] >= HV["freshHeavySets"] and (k not in last or d > last[k]):
                last[k] = d
    out = []
    for k, label in GROUPS:
        days = days_before(day, last[k]) if k in last else None
        out.append({"key": k, "label": label, "days_since": days, "fresh": days is None or days >= HV["freshDays"]})
    return out


def gym_status(ctx, day: str) -> dict:
    res = {"day": day, "signals": [], "trend": None, "ratio": None, "load7": 0.0, "chronic": 0.0, "sessions": 0, "lifts": None}

    def set_(key, label, tone, reason):
        res.update(key=key, label=label, tone=tone, reason=reason)

    if not ctx.hevy:
        set_("none", "Needs Hevy", "", "Garmin doesn't record exercises, sets or weights. Connect Hevy to track your lifting.")
        return res
    ev = [e for e in strength_events(ctx) if days_before(day, e["date"]) >= 0]

    def load_sum(lo, hi):
        return sum(e["load"] for e in in_window(day, ev, lambda e: e["date"], lo, hi))

    res["load7"], res["chronic"] = load_sum(0, 7), load_sum(0, 28) / 4
    res["ratio"] = res["load7"] / res["chronic"] if res["chronic"] > 0 else None
    prev_ratio = load_sum(7, 14) / res["chronic"] if res["chronic"] > 0 else None
    res["sessions"] = len(in_window(day, ev, lambda e: e["date"], 0, 28))
    dates = sorted(ctx.hevy_date(w) for w in ctx.hevy.get("workouts") or [])
    span_days = days_before(day, dates[0]) if dates else 0

    changes = []
    for lift in lift_history(ctx):
        pts = [p for p in lift["points"] if days_before(day, p["date"]) >= 0]
        cur = in_window(day, pts, lambda p: p["date"], 0, 28)
        prev = in_window(day, pts, lambda p: p["date"], 28, 56)
        if len(cur) >= HV["minSessions"] and len(prev) >= HV["minSessions"]:
            changes.append({"name": lift["name"], "cur": max(p["e1rm"] for p in cur), "prev": max(p["e1rm"] for p in prev)})
    res["lifts"] = changes

    def add(key, label, weight, verdict, detail):
        res["signals"].append({"key": key, "label": label, "weight": weight, "verdict": verdict, "detail": detail})

    if len(changes) >= HV["minLifts"]:
        up = sum(judge(c["cur"], c["prev"], HV["trendTol"]) == "up" for c in changes)
        down = sum(judge(c["cur"], c["prev"], HV["trendTol"]) == "down" for c in changes)
        sc = (up - down) / len(changes)
        add("lifts", "Lift progress", 2, "up" if sc > GS["trendCut"] else "down" if sc < -GS["trendCut"] else "flat",
            f"{up} of {len(changes)} main lifts up, {down} down (best 1RM, last 4 weeks vs the 4 before)")

    def sets_in(lo, hi):
        return sum(hevy_stats(e["w"])["sets"] if e["w"] else 0 for e in in_window(day, ev, lambda e: e["date"], lo, hi))

    s1, s0 = sets_in(0, 28), sets_in(28, 56)
    if s0 > 0:
        add("volume", "Weekly hard sets", 1, judge(s1, s0, HV["volumeTol"]), f"{num(s1 / 4, 1)} per week now vs {num(s0 / 4, 1)} before")
    sig = res["signals"]
    if len(sig) >= 2 or (len(sig) == 1 and sig[0]["key"] == "lifts"):
        W = sum(s["weight"] for s in sig)
        score = sum(s["weight"] * (1 if s["verdict"] == "up" else -1 if s["verdict"] == "down" else 0) for s in sig) / W
        res["trend"] = "up" if score > GS["trendCut"] else "down" if score < -GS["trendCut"] else "flat"

    rt = res["ratio"]
    lifts_down = any(s["key"] == "lifts" and s["verdict"] == "down" for s in sig)
    trend_text = {"up": "your lifts are going up", "down": "your lifts are slipping", "flat": "your lifts are steady"}.get(res["trend"], "")
    if span_days < GS["minDays"] or res["sessions"] < GS["minSessions"] or rt is None:
        set_("none", "No status", "", f"Needs at least {GS['minDays']} days of logged lifting and {GS['minSessions']} sessions in the last 4 weeks.")
    elif rt > GS["over"] or (rt > GS["overStressed"] and lifts_down):
        set_("overreaching", "Overreaching", "critical",
             f"This week's lifting load is {num(rt, 2)}× your 4-week average" + (" and lifts are dropping" if lifts_down else "") + ". Consider a lighter week.")
    elif rt < GS["detrain"] or (rt < GS["recovery"] and prev_ratio is not None and prev_ratio < GS["recovery"]):
        set_("detraining", "Detraining", "warning", f"Lifting has been well below your usual for a while ({num(rt, 2)}× your 4-week average). Strength fades first.")
    elif rt < GS["recovery"]:
        set_("recovery", "Recovery", "", f"A lighter lifting week ({num(rt, 2)}× your 4-week average), good for absorbing the work.")
    elif res["trend"] is None:
        set_("none", "No status", "", "Not enough repeated lifts yet to judge progress. Keep logging the same exercises.")
    elif res["trend"] == "down":
        set_("unproductive", "Unproductive", "warning", f"Lifting load is normal ({num(rt, 2)}×) but {trend_text}. Check sleep, food and recovery.")
    elif res["trend"] == "up" and rt <= GS["peakMax"]:
        set_("peaking", "Peaking", "good", f"Lifting load is easy to moderate ({num(rt, 2)}×) and {trend_text}. A good time to test strength.")
    elif res["trend"] == "up" and rt >= GS["productiveMin"]:
        set_("productive", "Productive", "good", f"Lifting load is solid ({num(rt, 2)}×) and {trend_text}. Keep going.")
    else:
        set_("maintaining", "Maintaining", "", f"Lifting load is in your normal range ({num(rt, 2)}×) and {trend_text}.")
    return res


def strength_swim_link(ctx) -> list[dict]:
    """Day-after comparisons: lifting vs not, and heavy legs vs not (HRV, resting HR, swim efficiency)."""
    ev = strength_events(ctx)
    lifted = {e["date"] for e in ev}
    heavy_legs = {e["date"] for e in ev if e["w"] and group_sets(ctx, e["w"])["legs"] >= HV["freshHeavySets"] + 2}
    sets = []

    def split(items, pick, in_set, label, unit, lower_better):
        a = [pick(x) for x in items if add_days(x["date"], -1) in in_set]
        b = [pick(x) for x in items if add_days(x["date"], -1) not in in_set]
        a, b = [v for v in a if nz(v)], [v for v in b if nz(v)]
        sets.append((label, unit, lower_better, a, b))

    hrv_days = [d for d in ctx.days if d.get("hrv") and nz(d["hrv"].get("avg"))]
    rhr_days = [d for d in ctx.days if nz(d.get("rhr"))]
    swims = [{"date": act_date(a), "e": a["distance"] / ((a.get("movingDuration") or a["duration"]) / 60) / a["averageHR"]}
             for a in ctx.acts if is_swim(a) and f(a.get("distance")) >= TS["swimMinDist"] and a.get("averageHR")
             and (a.get("movingDuration") or a.get("duration"))]
    for an, in_set in (("after lifting", lifted), ("after heavy leg days", heavy_legs)):
        split(hrv_days, lambda d: d["hrv"]["avg"], in_set, f"HRV, {an}", "ms", False)
        split(rhr_days, lambda d: d["rhr"], in_set, f"Resting HR, {an}", "bpm", True)
        split(swims, lambda s: s["e"], in_set, f"Swim efficiency, {an}", "m/min/bpm", False)
    out = []
    for label, unit, lower, a, b in sets:
        ok = len(a) >= HV["pairMinN"] and len(b) >= HV["pairMinN"]
        ma, mb = avg(a), avg(b)
        diff = ((ma - mb) / mb * 100) if ok and mb else None
        better = None if diff is None or ma == mb else ((ma > mb) == (not lower))
        out.append({"label": label, "unit": unit, "lower_is_better": lower, "enough_data": ok, "n_after": len(a), "n_other": len(b),
                    "mean_after": r(ma, 3), "mean_other": r(mb, 3), "diff_pct": r(diff, 1), "better": better,
                    "min_n": HV["pairMinN"]})
    return out
