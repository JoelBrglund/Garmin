"""Recovery facts for one day: HRV, resting heart rate, sleep and recent load, each against a personal baseline.

Every value is a plain reading, a baseline and a status word. The 0-100 readiness score (for the Today ring) is built from the
same four facts and kept inside the verdict's band, so the ring never contradicts the sentence. Pure functions of a Ctx;
anything missing is None (never an error).
"""
from __future__ import annotations

import math

from calc_config import RD, RS
from calc_strength import load_events
from calc_util import avg, days_before, nz, r, sd_pop
from verdict import MIN_FACTS, verdict


def band_status(v, lo, hi):
    """'below range' / 'in range' / 'above range', or None when the value or band is missing."""
    if not nz(v) or not nz(lo) or not nz(hi):
        return None
    return "below range" if v < lo else "above range" if v > hi else "in range"


def _hrv_fact(rows):
    """rows: day rows up to the day, newest first."""
    cur = rows[0]
    nights = [(d.get("hrv") or {}).get("avg") for d in rows[:RD["nights"]]]
    nights = [v for v in nights if nz(v)]
    avg3 = avg(nights) if len(nights) >= 2 else None
    last = (cur.get("hrv") or {}).get("avg")
    last = last if nz(last) else None
    prior = [v for v in ((d.get("hrv") or {}).get("avg") for d in rows[1:1 + RD["hrvBaselineDays"]]) if nz(v)]
    mean = avg(prior) if len(prior) >= RD["minBaselineValues"] else None
    sd = sd_pop(prior) if len(prior) >= RD["minSdValues"] else None
    # Garmin's own "balanced" range, from the day itself or the most recent day in the last week that has one.
    garmin = None
    for d in rows[:RD["garminBandMaxAgeDays"] + 1]:
        h = d.get("hrv") or {}
        if nz(h.get("low")) and nz(h.get("high")):
            garmin = (h["low"], h["high"])
            break
    if garmin:
        lo, hi, source = garmin[0], garmin[1], "garmin"
    elif mean is not None:
        spread = max(sd or 0, mean * RD["hrvMinSdShare"])
        lo, hi, source = mean - spread, mean + spread, "personal"
    else:
        lo = hi = source = None
    h0 = cur.get("hrv") or {}
    return {
        "last_night": last, "avg_3night": r(avg3, 1), "nights_used": len(nights),
        "weekly_avg": r(h0.get("weekly"), 1) if nz(h0.get("weekly")) else None,
        "garmin_status": h0.get("status"),
        "baseline_low": r(lo, 1), "baseline_high": r(hi, 1), "baseline_mean": r(mean, 1), "baseline_source": source,
        "baseline_days": len(prior),
        "status": band_status(avg3, lo, hi),
    }


def _rhr_fact(rows):
    cur = rows[0].get("rhr")
    cur = cur if nz(cur) else None
    prior = [v for v in (d.get("rhr") for d in rows[1:1 + RD["rhrBaselineDays"]]) if nz(v)]
    mean = avg(prior) if len(prior) >= RD["minBaselineValues"] else None
    sd = sd_pop(prior) if len(prior) >= RD["minSdValues"] else None
    lo = hi = None
    if mean is not None:
        spread = max(sd or 0, RD["rhrMinSd"])
        lo, hi = mean - spread, mean + spread
    return {
        "today": cur, "baseline_mean": r(mean, 1), "baseline_sd": r(sd, 1), "baseline_low": r(lo, 1), "baseline_high": r(hi, 1),
        "baseline_days": len(prior), "diff": r(cur - mean, 1) if cur is not None and mean is not None else None,
        "status": band_status(cur, lo, hi),
    }


def _sleep_fact(rows):
    s = rows[0].get("sleep") or {}
    score = s.get("score") if nz(s.get("score")) else None
    total = s.get("total") if nz(s.get("total")) else None
    need = s["needMinutes"] * 60 if nz(s.get("needMinutes")) and s["needMinutes"] else None
    scores = [v for v in ((d.get("sleep") or {}).get("score") for d in rows[:RD["nights"]]) if nz(v)]
    pct = total / need if total is not None and need else None
    score_status = None if score is None else "below range" if score < RD["sleepScoreLow"] else \
        "above range" if score >= RD["sleepScoreHigh"] else "in range"
    dur_status = None if pct is None else "below range" if pct < RD["sleepNeedLow"] else \
        "above range" if pct >= RD["sleepNeedHigh"] else "in range"
    known = [x for x in (score_status, dur_status) if x]
    status = None if not known else "below range" if "below range" in known else \
        "above range" if "above range" in known else "in range"
    return {
        "score": score, "quality": s.get("quality"), "duration_s": total, "need_s": need,
        "duration_pct_of_need": r(pct * 100, 0) if pct is not None else None,
        "avg_score_3night": r(avg(scores), 1) if len(scores) >= 2 else None,
        "score_status": score_status, "duration_status": dur_status, "status": status,
    }


def _load_fact(ctx, rows, day):
    """Recent decayed load against your usual daily load (all training, lifting at the gym load).

    ratio = (load of the last 10 days, each workout fading with a 1.4-day half-life) / (usual daily load x 2.54), so
    1.0 means 'about what a steady training day-to-day looks like'.
    """
    ev = [e for e in load_events(ctx) if days_before(day, e["date"]) >= 0]
    k = math.log(2) / RD["halfLifeDays"]
    decayed = sum(e["load"] * math.exp(-k * days_before(day, e["date"])) for e in ev if days_before(day, e["date"]) < 10)
    daily = sum(e["load"] for e in ev if days_before(day, e["date"]) < 28) / 28
    if not daily > 0 or len(rows) < RD["minDays"]:
        return {"ratio": None, "status": None, "recent_load": None, "usual_daily_load": None}
    ratio = decayed / (daily * RD["steadyLoad"])
    status = "light" if ratio < RD["loadLight"] else "heavy" if ratio > RD["loadHeavy"] else "usual"
    return {"ratio": r(ratio, 2), "status": status, "recent_load": r(decayed, 1), "usual_daily_load": r(daily, 1)}


def _good(x, lo, hi, higher_is_better=True):
    """0..1 for where x sits against a range. Past the good edge 1; inside the range 1 down to 0.5; below it 0.5 down to 0
    (one range-width away). Lower-is-better readings are mirrored. None when anything is missing."""
    if not nz(x) or not nz(lo) or not nz(hi) or hi <= lo:
        return None
    if not higher_is_better:
        x = lo + hi - x
    if x >= hi:
        return 1.0
    if x >= lo:
        return 0.5 + 0.5 * (x - lo) / (hi - lo)
    return 0.5 * max(0.0, 1 - (lo - x) / (hi - lo))


def readiness(hrv, rhr, sleep, load, level) -> dict:
    """{'score': 0-100 | None, 'level'}. Each known fact adds up to 25 points; with fewer than all four the sum is scaled up.
    The score is then clamped into the verdict level's band (unknown level: no score)."""
    parts = [
        _good(hrv["avg_3night"], hrv["baseline_low"], hrv["baseline_high"]),
        _good(rhr["today"], rhr["baseline_low"], rhr["baseline_high"], higher_is_better=False),
        _avg_good([
            _good(sleep["score"], RD["sleepScoreLow"], RD["sleepScoreHigh"]),
            _good(sleep["duration_pct_of_need"] / 100 if nz(sleep["duration_pct_of_need"]) else None,
                  RD["sleepNeedLow"], RD["sleepNeedHigh"]),
        ]),
        _good(load["ratio"], RD["loadLight"], RD["loadHeavy"], higher_is_better=False),
    ]
    known = [p for p in parts if p is not None]
    if level not in RS["bands"] or len(known) < MIN_FACTS:
        return {"score": None, "level": level}
    lo, hi = RS["bands"][level]
    score = round(sum(known) * RS["pointsPerFact"] * len(parts) / len(known))
    return {"score": max(lo, min(hi, score)), "level": level}


def _avg_good(vals):
    vals = [v for v in vals if v is not None]
    return sum(vals) / len(vals) if vals else None


def recovery_for(ctx, day: str) -> dict | None:
    rows = [d for d in ctx.days if d["date"] <= day][::-1]  # newest first
    if not rows:
        return None
    hrv, rhr, sleep, load = _hrv_fact(rows), _rhr_fact(rows), _sleep_fact(rows), _load_fact(ctx, rows, day)
    v = verdict(hrv["status"], rhr["status"], sleep["status"], load["status"])
    return {"date": day, "hrv": hrv, "resting_hr": rhr, "sleep": sleep, "load": load, "verdict": v,
            "readiness": readiness(hrv, rhr, sleep, load, v["level"])}
