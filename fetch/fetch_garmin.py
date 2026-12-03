"""Download Garmin data with the Garmin Personal API and save it as one tidy JSON file.

Usage (from the repository folder):
    python fetch/fetch_garmin.py            # writes data/data.json

The API key is read from the GARMIN_PERSONAL_API_KEY environment variable, or, when
running on your own computer, from "Garmin API.env" in the folder above the repository.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

try:  # Use the operating system's trusted certificates (fixes SSL errors behind antivirus/proxies).
    import truststore

    truststore.inject_into_ssl()
except ImportError:
    pass

from garmin_personal_api import GarminPersonalApiClient, HttpError, PersonalApiAuthenticator

import encrypt
import fetch_hevy
import summarize

REPO = Path(__file__).resolve().parents[1]
LOCAL_KEY_FILE = REPO.parent / "Garmin API.env"
OUT_FILE = REPO / "data" / "data.json"
HISTORY_DAYS = int(os.environ.get("HISTORY_DAYS", "365"))
MAX_ACTIVITIES = 1000

# Incremental update: instead of downloading all HISTORY_DAYS from Garmin every time, re-download only the
# last INCREMENTAL_DAYS (Garmin revises recent days, e.g. sleep scores) and keep the older days from the
# previously published data. A full download still happens when there is no usable previous data, when the
# gap since the last run is too big, every FULL_REFRESH_DAYS days as a safety net, or with FULL_FETCH=1.
INCREMENTAL_DAYS = int(os.environ.get("INCREMENTAL_DAYS", "14"))
FULL_REFRESH_DAYS = int(os.environ.get("FULL_REFRESH_DAYS", "7"))
PREVIOUS_DATA_URL = os.environ.get("PREVIOUS_DATA_URL", "https://joelbrglund.github.io/Garmin/data.enc")

# Activity fields that are not needed on the dashboard (personal info and location).
ACTIVITY_SKIP = ("owner", "startLatitude", "startLongitude", "endLatitude", "endLongitude",
                 "activityUUID", "userProfileId", "privacy")


def is_temporary(e: Exception) -> bool:
    """Worth retrying: Garmin rate limits (429), server errors (5xx) and network hiccups.

    Not worth retrying: a wrong or expired key (401/403) or a bad request (4xx), which would fail again.
    """
    if isinstance(e, HttpError):
        return e.status_code == 429 or e.status_code >= 500
    return not isinstance(e, (KeyError, ValueError, TypeError, AttributeError))


def with_retries(fn, what: str, attempts: int = 4, first_wait: float = 5):
    """Call fn(); on a temporary error wait (5 s, 10 s, 20 s) and try again before giving up."""
    wait = first_wait
    for attempt in range(1, attempts + 1):
        try:
            return fn()
        except Exception as e:
            if attempt == attempts or not is_temporary(e):
                raise
            status = f" HTTP {e.status_code}" if isinstance(e, HttpError) else ""
            print(f"Retrying {what} ({attempt}/{attempts - 1}) after {type(e).__name__}{status}", file=sys.stderr)
            time.sleep(wait)
            wait *= 2


def load_api_key() -> str:
    key = os.environ.get("GARMIN_PERSONAL_API_KEY", "").strip()
    if not key and LOCAL_KEY_FILE.exists():
        text = LOCAL_KEY_FILE.read_text(encoding="utf-8").strip()
        # Accept either a bare key or a KEY=VALUE line.
        key = text.split("=", 1)[1].strip().strip("'\"") if "=" in text else text
    if not key:
        sys.exit("No API key: set GARMIN_PERSONAL_API_KEY or create '../Garmin API.env'.")
    return key


def chunks(start: date, end: date, size: int):
    """Split a date range into pieces of at most `size` days (Garmin limits range lengths)."""
    while start <= end:
        stop = min(start + timedelta(days=size - 1), end)
        yield start, stop
        start = stop + timedelta(days=1)


def g(obj, *path, default=None):
    """Safely read a nested value: g(d, "a", "b") == d["a"]["b"] or default."""
    for p in path:
        if not isinstance(obj, dict) or obj.get(p) is None:
            return default
        obj = obj[p]
    return obj


def to_ms(value):
    """Garmin timestamps arrive as epoch milliseconds or as ISO strings; return epoch ms."""
    if value is None or isinstance(value, (int, float)):
        return value
    try:
        return int(datetime.fromisoformat(str(value).replace(" ", "T")).replace(tzinfo=timezone.utc).timestamp() * 1000)
    except ValueError:
        return None


def series(values):
    """Turn [[timestamp, value], ...] into a clean list, dropping empty readings."""
    return [[to_ms(t), v] for t, v, *_ in (values or []) if v is not None and v >= 0]


def daily_row(d: dict) -> dict:
    st = d.get("stress") or {}
    bb = d.get("bodyBattery") or {}
    sec = lambda k: (st.get(k) or 0) // 1000
    return {
        "date": d["calendarDate"],
        "steps": g(d, "movement", "steps", "value"),
        "stepGoal": g(d, "movement", "steps", "goal"),
        "distance": g(d, "movement", "steps", "distanceInMeters"),
        "floors": g(d, "movement", "floorsAscended", "value"),
        "floorsGoal": g(d, "movement", "floorsAscended", "goal"),
        "kcalTotal": g(d, "calories", "burnedTotal"),
        "kcalActive": g(d, "calories", "burnedActive"),
        "kcalResting": g(d, "calories", "burnedResting"),
        "rhr": g(d, "heartRate", "restingValue"),
        "hrMin": g(d, "heartRate", "minValue"),
        "hrMax": g(d, "heartRate", "maxValue"),
        "imModerate": g(d, "intensityMinutes", "moderate"),
        "imVigorous": g(d, "intensityMinutes", "vigorous"),
        "imGoal": g(d, "intensityMinutes", "goal"),
        "stressAvg": st.get("avgLevel"),
        "stressMax": st.get("maxLevel"),
        "stressQualifier": st.get("qualifier"),
        "stressSeconds": {
            "rest": sec("restDurationInMillis"),
            "low": sec("lowStressDurationInMillis"),
            "medium": sec("mediumStressDurationInMillis"),
            "high": sec("highStressDurationInMillis"),
            "activity": sec("activityDurationInMillis"),
            "unmeasured": sec("uncategorizedDurationInMillis"),
        } if st else None,
        "bbMax": bb.get("maxValue"),
        "bbMin": bb.get("minValue"),
        "bbCharged": bb.get("chargedValue"),
        "bbDrained": bb.get("drainedValue"),
        "bbLatest": bb.get("latestValue"),
        "bbFeedback": g(bb, "endOfDayDynamicFeedbackEvent", "feedbackLongType")
                      or g(bb, "dynamicFeedbackEvent", "feedbackLongType"),
        "bbEvents": [
            {"type": e.get("eventType"), "start": e.get("eventStartTimeLocal"),
             "minutes": round((e.get("durationInMillis") or 0) / 60000),
             "impact": e.get("bodyBatteryImpact"), "feedback": e.get("shortFeedback")}
            for e in bb.get("activityEvents") or []
        ],
        "respAvg": g(d, "respiration", "avgValue"),
        "respMin": g(d, "respiration", "minValue"),
        "respMax": g(d, "respiration", "maxValue"),
        "hydrationMl": g(d, "hydration", "consumedInMl"),
        "hydrationGoalMl": g(d, "hydration", "goalInMl"),
    }


def sleep_row(s: dict) -> dict:
    scores = s.get("sleepScores") or {}
    return {
        "score": g(scores, "overall", "value"),
        "quality": g(scores, "overall", "qualifierKey"),
        "total": s.get("sleepTimeSeconds"),
        "deep": s.get("deepSleepSeconds"),
        "light": s.get("lightSleepSeconds"),
        "rem": s.get("remSleepSeconds"),
        "awake": s.get("awakeSleepSeconds"),
        "nap": s.get("napTimeSeconds"),
        "start": s.get("sleepStartTimestampLocal"),
        "end": s.get("sleepEndTimestampLocal"),
        "avgHR": s.get("avgHeartRate"),
        "avgStress": s.get("avgSleepStress"),
        "respAvg": s.get("averageRespirationValue"),
        "respMin": s.get("lowestRespirationValue"),
        "respMax": s.get("highestRespirationValue"),
        "awakeCount": s.get("awakeCount"),
        "needMinutes": g(s, "sleepNeed", "actual"),
        "feedback": s.get("sleepScoreFeedback"),
        "insight": s.get("sleepScorePersonalizedInsight") or s.get("sleepScoreInsight"),
        "factors": {k: {"value": v.get("value"), "quality": v.get("qualifierKey")}
                    for k, v in scores.items() if k != "overall" and isinstance(v, dict)},
    }


def hrv_row(h: dict) -> dict:
    b = h.get("baseline") or {}
    return {
        "avg": h.get("lastNightAvg"),
        "weekly": h.get("weeklyAvg"),
        "high5": h.get("lastNight5MinHigh"),
        "status": h.get("status"),
        "feedback": h.get("feedbackPhrase"),
        "low": b.get("balancedLow"),
        "high": b.get("balancedUpper"),
        "lowUpper": b.get("lowUpper"),
    }


def activity_row(a: dict) -> dict:
    row = {k: v for k, v in a.items()
           if not k.startswith(ACTIVITY_SKIP) and not isinstance(v, (dict, list)) and v is not None}
    row["type"] = g(a, "activityType", "typeKey", default="other")
    if a.get("summarizedExerciseSets"):
        row["exerciseSets"] = a["summarizedExerciseSets"]
    return row


def load_previous() -> dict | None:
    """The data from the last run: the local data/data.json, else the published data.enc (decrypted).

    Returns None when neither is available or readable; the caller then does a full download.
    Prints only the kind of problem, never any content.
    """
    try:
        if OUT_FILE.exists():
            return json.loads(OUT_FILE.read_text(encoding="utf-8"))
        passphrase = os.environ.get("DASHBOARD_PASSPHRASE", "")
        if not passphrase or not PREVIOUS_DATA_URL:
            return None
        req = urllib.request.Request(f"{PREVIOUS_DATA_URL}?t={int(time.time())}", headers={"Cache-Control": "no-cache"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            blob = json.loads(resp.read().decode("utf-8"))
        return json.loads(encrypt.decrypt(blob, passphrase))
    except Exception as e:  # Any problem just means: do a full download.
        print(f"Previous data not usable ({type(e).__name__}); doing a full download.", file=sys.stderr)
        return None


def full_fetch_reason(prev: dict | None, today: date) -> str | None:
    """Why a full download is needed, or None when an incremental update is safe."""
    if os.environ.get("FULL_FETCH") == "1":
        return "requested"
    if not prev or not prev.get("days") or not isinstance(prev.get("activities"), list):
        return "no previous data"
    if int(prev.get("historyDays") or 0) < HISTORY_DAYS:
        return "history length changed"
    try:
        last_full = date.fromisoformat(prev["fullAt"])
        last_run = datetime.fromisoformat(prev["generatedAt"]).date()
    except (KeyError, ValueError, TypeError):
        return "previous data has no timestamps"
    if (today - last_full).days >= FULL_REFRESH_DAYS:
        return "weekly safety refresh"
    if (today - last_run).days > INCREMENTAL_DAYS - 3:  # keep an overlap so no day falls into a gap
        return "gap since the last run"
    return None


def merge_days(prev_days: list[dict], new_days: dict[str, dict], history_start: date) -> dict[str, dict]:
    """Older days come from the previous data; re-downloaded days are laid over them, so a data type
    that failed this time (see errors) keeps its previous values instead of vanishing."""
    merged = {d["date"]: d for d in prev_days if d.get("date", "") >= history_start.isoformat()}
    for k, row in new_days.items():
        merged[k] = {**merged.get(k, {}), **row}
    return merged


def merge_activities(prev_activities: list[dict], new_activities: list[dict], history_start: date,
                     window_start: date, failed: bool) -> list[dict]:
    """Keep older activities from the previous data; if the download failed, keep the recent ones too."""
    kept = {a["activityId"]: a for a in prev_activities
            if a.get("activityId") is not None
            and history_start.isoformat() <= str(a.get("startTimeLocal", ""))[:10]
            and (failed or str(a.get("startTimeLocal", ""))[:10] < window_start.isoformat())}
    kept.update({a["activityId"]: a for a in new_activities if a.get("activityId") is not None})
    return list(kept.values()) + [a for a in new_activities if a.get("activityId") is None]


def make_summary(data: dict, today: date) -> dict | None:
    """The derived `summary` block. Never raises: on any failure the type is logged (no health data) and None is
    returned, so the site falls back to its own calculations."""
    try:
        summary = summarize.summarise(data, today.isoformat())
        if summary.get("errors"):
            print(f"WARNING summary sections failed: {', '.join(summary['errors'])}", file=sys.stderr)
        return summary
    except Exception as e:
        print(f"WARNING summary failed: {type(e).__name__}", file=sys.stderr)
        return None


def main() -> None:
    key = load_api_key()
    with PersonalApiAuthenticator() as auth:
        token = with_retries(lambda: auth.obtain_token(key), "Garmin login")

    errors: list[str] = []

    def safe(label, fn, default=None):
        try:
            return with_retries(fn, label)
        except Exception as e:  # Keep going so one failing data type doesn't stop the update.
            errors.append(f"{label}: {type(e).__name__}: {str(e)[:200]}")
            print("WARNING", errors[-1], file=sys.stderr)
            return default

    with GarminPersonalApiClient(token.access_token) as c:
        profile = safe("profile", c.get_user_profile_settings, {}) or {}
        tz = ZoneInfo(profile.get("timeZone") or "UTC")
        today = datetime.now(tz).date()
        history_start = today - timedelta(days=HISTORY_DAYS - 1)

        prev = load_previous()
        reason = full_fetch_reason(prev, today)
        incremental = reason is None
        start = max(history_start, today - timedelta(days=INCREMENTAL_DAYS - 1)) if incremental else history_start
        print(f"Garmin download: incremental, last {(today - start).days + 1} days" if incremental
              else f"Garmin download: full, {HISTORY_DAYS} days ({reason})")

        days: dict[str, dict] = {}
        for a, b in chunks(start, today, 180):
            for d in g(safe("daily summaries", lambda: c.get_daily_summaries(a, b), {}), "data", default=[]):
                days[d["calendarDate"]] = daily_row(d)

        def day(date_str):
            return days.setdefault(date_str, {"date": date_str})

        for a, b in chunks(start, today, 28):
            for s in safe("sleep", lambda: c.get_daily_sleep_summaries(a, b), []) or []:
                if s.get("sleepTimeSeconds"):
                    day(s["calendarDate"])["sleep"] = sleep_row(s)

        for a, b in chunks(start, today, 180):
            for h in g(safe("hrv", lambda: c.get_daily_hrv_summaries(a, b), {}), "hrvSummaries", default=[]):
                day(h["calendarDate"])["hrv"] = hrv_row(h)

        weights = safe("weight", lambda: c.get_weight_measurements(start, today), {}) or {}
        for w in weights.get("dailyWeightSummaries") or []:
            lw = w.get("latestWeight") or {}
            if lw.get("weight"):
                row = day(w["summaryDate"])
                row["weightKg"] = round(lw["weight"] / 1000, 2)
                row["bmi"] = lw.get("bmi")
                row["bodyFat"] = lw.get("bodyFat")
                row["muscleMassKg"] = round(lw["muscleMass"] / 1000, 2) if lw.get("muscleMass") else None

        activities = []
        while len(activities) < MAX_ACTIVITIES:
            page = safe("activities", lambda: c.search_activities(
                start=len(activities), limit=50, start_date=start, end_date=today), []) or []
            activities += [activity_row(a) for a in page]
            if len(page) < 50:
                break

        if incremental:
            failed = any(e.startswith("activities") for e in errors)
            activities = merge_activities(prev["activities"], activities, history_start, start, failed)

        hr_day = safe("heart rate (today)", lambda: c.get_daily_heart_rate(today), {}) or {}
        bb_day = safe("body battery (today)", lambda: c.get_daily_body_battery(today, today), []) or []
        intraday = {
            "date": today.isoformat(),
            "hr": series(hr_day.get("heartRateValues")),
            "bodyBattery": series(bb_day[-1].get("bodyBatteryValuesArray")) if bb_day else [],
            "rhr7dayAvg": hr_day.get("lastSevenDaysAvgRestingHeartRate"),
        }
        # When did the watch last deliver data to Garmin? The newest heart-rate reading (today, else yesterday) or workout end.
        last_sync = max((t for t, _ in intraday["hr"]), default=None)
        if last_sync is None:
            hr_prev = safe("heart rate (yesterday)", lambda: c.get_daily_heart_rate(today - timedelta(days=1)), {}) or {}
            last_sync = max((t for t, _ in series(hr_prev.get("heartRateValues"))), default=None)
        for a in activities:
            end = (a.get("beginTimestamp") or 0) + int((a.get("duration") or 0) * 1000)
            if end and (last_sync is None or end > last_sync):
                last_sync = end
        fitness_age = safe("fitness age", lambda: c.get_fitness_age(today), None)
        hr_zones = safe("heart rate zones", c.get_heart_rate_zones, None)

    # Optional: strength workouts from Hevy (skipped silently when no key is set).
    hevy = safe("hevy", lambda: fetch_hevy.fetch(history_start))
    if hevy:
        print(f"Hevy: {len(hevy['workouts'])} workouts, {len(hevy['templates'])} exercise types")

    if incremental:
        days = merge_days(prev["days"], days, history_start)

    data = {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "fullAt": prev["fullAt"] if incremental else today.isoformat(),
        "historyDays": HISTORY_DAYS,
        "timezone": str(tz),
        "units": profile.get("measurementSystem", "metric"),
        "timeFormat": "12" if "twelve" in str(g(profile, "timeFormat", "formatKey", default="")) else "24",
        "days": [days[k] for k in sorted(days)],
        "activities": sorted(activities, key=lambda a: a.get("startTimeLocal", ""), reverse=True),
        "intraday": intraday,
        "lastSync": last_sync,
        "fitnessAge": fitness_age,
        "hrZones": hr_zones,
        "errors": errors,
    }
    if hevy:
        data["hevy"] = hevy
    data["summary"] = make_summary(data, today)
    OUT_FILE.parent.mkdir(exist_ok=True)
    OUT_FILE.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"Saved {len(data['days'])} days and {len(activities)} activities to {OUT_FILE.relative_to(REPO)}"
          + (f" ({len(errors)} warnings)" if errors else ""))


if __name__ == "__main__":
    main()
