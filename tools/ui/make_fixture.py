"""Build a deterministic, made-up data.json (same format as fetch/fetch_garmin.py writes) for UI regression tests.

Nothing here is real health data. "Today" is a constant, the random generator is seeded, so two runs produce
byte-identical JSON. With --site-copy DIR it writes an encrypted data.enc into DIR (an empty folder is created if needed;
add --site-src app/dist to copy a built app there first). The passphrase is below, with very few PBKDF2 rounds so unlocking
is instant. It never writes into the repository.

    python3 tools/ui/make_fixture.py --json out.json
    python3 tools/ui/make_fixture.py --site-copy /tmp/scratch-site [--site-src app/dist]
    python3 tools/ui/make_fixture.py --json out.json --variant no-swims    # same data with parts missing
"""
from __future__ import annotations

import argparse
import json
import random
import shutil
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "fetch"))

PASSPHRASE = "test passphrase 1234"
TODAY = date(2026, 12, 2)                                        # a Wednesday
TZ = ZoneInfo("Europe/Stockholm")
NOW_UTC = datetime(2026, 12, 2, 9, 30, 0, tzinfo=timezone.utc)   # the browser clock is frozen to this
GENERATED_UTC = datetime(2026, 12, 2, 9, 20, 0, tzinfo=timezone.utc)
DAYS = 120
SEED = 20261202
TEST_ITERATIONS = 1000


def ms(dt: datetime) -> int:
    return int(dt.timestamp() * 1000)


def build() -> dict:
    rnd = random.Random(SEED)
    start = TODAY - timedelta(days=DAYS - 1)
    dates = [start + timedelta(days=i) for i in range(DAYS)]

    # ---------- daily rows ----------
    days = []
    for i, d in enumerate(dates):
        is_today = d == TODAY
        trend = i / DAYS
        rhr = round(54 - 3 * trend + rnd.gauss(0, 1.6))
        hrv_avg = round(52 + 6 * trend + rnd.gauss(0, 5))
        total = int(7.0 * 3600 + rnd.gauss(0, 2700))
        deep, rem = int(total * rnd.uniform(0.14, 0.2)), int(total * rnd.uniform(0.2, 0.26))
        awake = int(rnd.uniform(600, 2400))
        score = max(40, min(97, int(78 + (total - 25200) / 600 + rnd.gauss(0, 5))))
        bed = datetime(d.year, d.month, d.day, 0, 0) - timedelta(minutes=int(rnd.uniform(40, 130)))
        row = {
            "date": d.isoformat(),
            "steps": None if is_today else int(rnd.uniform(5000, 14000)),
            "stepGoal": 10000, "distance": None if is_today else int(rnd.uniform(4000, 11000)),
            "floors": int(rnd.uniform(3, 20)), "floorsGoal": 10,
            "kcalTotal": int(rnd.uniform(2400, 3200)), "kcalActive": int(rnd.uniform(500, 1200)), "kcalResting": 1800,
            "rhr": rhr, "hrMin": rhr - 4, "hrMax": int(rnd.uniform(120, 175)),
            "imModerate": int(rnd.uniform(0, 80)), "imVigorous": int(rnd.uniform(0, 60)), "imGoal": 150,
            "stressAvg": int(rnd.uniform(22, 42)), "stressMax": int(rnd.uniform(70, 98)), "stressQualifier": "BALANCED",
            "stressSeconds": {"rest": 30000, "low": 20000, "medium": 9000, "high": 1200, "activity": 3600, "unmeasured": 22000},
            "bbMax": int(rnd.uniform(85, 100)), "bbMin": int(rnd.uniform(5, 25)), "bbCharged": int(rnd.uniform(50, 80)),
            "bbDrained": int(rnd.uniform(60, 90)), "bbLatest": int(rnd.uniform(20, 60)), "bbFeedback": None, "bbEvents": [],
            "respAvg": round(rnd.uniform(14, 17), 1), "respMin": 9.0, "respMax": 24.0,
            "hydrationMl": None, "hydrationGoalMl": None,
        }
        if not (rnd.random() < 0.06 and not is_today):  # a few nights without sleep data
            q = "EXCELLENT" if score >= 90 else "GOOD" if score >= 80 else "FAIR" if score >= 60 else "POOR"
            row["sleep"] = {
                "score": score, "quality": q, "total": total, "deep": deep, "light": total - deep - rem, "rem": rem,
                "awake": awake, "nap": None,
                "start": ms(bed.replace(tzinfo=timezone.utc)), "end": ms((bed + timedelta(seconds=total + awake)).replace(tzinfo=timezone.utc)),
                "avgHR": rhr + 4, "avgStress": 14, "respAvg": round(rnd.uniform(13.5, 16.5), 1), "respMin": 10.0, "respMax": 21.0,
                "awakeCount": int(rnd.uniform(1, 6)), "needMinutes": 480,
                "feedback": "POSITIVE_LONG_AND_DEEP" if score >= 80 else "NEGATIVE_LONG_BUT_NOT_ENOUGH_REM",
                "insight": "OPTIMAL_STRUCTURE" if score >= 80 else None,
                "factors": {
                    "totalDuration": {"value": min(100, int(total / 288)), "quality": "GOOD"},
                    "deepPercentage": {"value": int(deep / total * 100), "quality": "EXCELLENT"},
                    "remPercentage": {"value": int(rem / total * 100), "quality": "GOOD"},
                    "restlessness": {"value": None, "quality": "FAIR"},
                    "awakeCount": {"value": None, "quality": "GOOD"},
                    "stress": {"value": None, "quality": "GOOD"},
                },
            }
        if not (rnd.random() < 0.05 and not is_today):
            st = "BALANCED" if hrv_avg >= 46 else "UNBALANCED"
            row["hrv"] = {"avg": hrv_avg, "weekly": hrv_avg + rnd.randint(-3, 3), "high5": hrv_avg + 25, "status": st,
                          "feedback": "HRV_BALANCED" if st == "BALANCED" else "HRV_UNBALANCED_1",
                          "low": 44, "high": 66, "lowUpper": 40}
        if i % 4 == 0:
            row["weightKg"] = round(79.5 - 1.2 * trend + rnd.gauss(0, 0.3), 2)
            row["bmi"] = 24.1
            row["bodyFat"] = 15.5
            row["muscleMassKg"] = 36.2
        days.append(row)

    # ---------- activities ----------
    acts: list[dict] = []
    next_id = [9_000_000_000]
    rhr_by = {r["date"]: r["rhr"] for r in days}

    def local_dt(d: date, hh: int, mm: int) -> datetime:
        return datetime(d.year, d.month, d.day, hh, mm, tzinfo=TZ)

    def base(d, hh, mm, typ, name, secs, **extra):
        loc = local_dt(d, hh, mm)
        gmt = loc.astimezone(timezone.utc)
        next_id[0] += rnd.randint(1000, 90000)
        a = {"activityId": next_id[0], "activityName": name, "startTimeLocal": loc.strftime("%Y-%m-%d %H:%M:%S"),
             "startTimeGMT": gmt.strftime("%Y-%m-%d %H:%M:%S"), "beginTimestamp": ms(gmt), "type": typ,
             "duration": float(secs), "movingDuration": float(secs), "elapsedDuration": float(secs),
             "calories": round(secs / 60 * rnd.uniform(6, 10)), "locationName": "Stockholm"}
        a.update(extra)
        acts.append(a)
        return a

    def strength(d, hh, name):
        secs = rnd.randint(3000, 4200)
        cats = ["BENCH_PRESS", "SHOULDER_PRESS", "ROW", "CURL"] if "Upper" in name else ["SQUAT", "DEADLIFT", "LUNGE", "CALF_RAISE"]
        sets = [{"category": c, "subCategory": None, "sets": rnd.randint(3, 4), "reps": rnd.randint(24, 40),
                 "volume": float(rnd.randint(1500, 6000) * 1000), "duration": float(rnd.randint(300, 700) * 1000)} for c in cats]
        tot_sets = sum(s["sets"] for s in sets)
        return base(d, hh, rnd.choice([0, 15, 30]), "strength_training", name, secs, averageHR=rnd.randint(98, 118),
                    maxHR=rnd.randint(135, 160), activityTrainingLoad=round(rnd.uniform(35, 75), 1),
                    aerobicTrainingEffect=round(rnd.uniform(1.0, 2.2), 1), anaerobicTrainingEffect=round(rnd.uniform(0.2, 1.6), 1),
                    totalSets=tot_sets, activeSets=tot_sets, totalReps=sum(s["reps"] for s in sets), exerciseSets=sets)

    def swim(d, pool_m):
        dist = rnd.choice([1500, 1800, 2000, 2200, 2500])
        moving = dist / rnd.uniform(0.78, 0.86)
        elapsed = moving * rnd.uniform(1.25, 1.5)
        lengths = int(dist / pool_m)
        swolf = round(rnd.uniform(38, 44) + (6 if pool_m == 50 else 0), 1)
        hr = rnd.randint(124, 140)
        a = base(d, 17, 30, "lap_swimming", "Pool Swim", elapsed, movingDuration=round(moving, 1), elapsedDuration=round(elapsed, 1),
                 distance=float(dist), averageSpeed=round(dist / moving, 3), maxSpeed=round(dist / moving * 1.4, 3),
                 averageHR=hr, maxHR=hr + 22, poolLength=float(pool_m * 100), activeLengths=lengths, strokes=lengths * 16,
                 avgStrokes=16.0, averageSwolf=swolf, averageSwimCadenceInStrokesPerMinute=round(rnd.uniform(28, 34), 1),
                 avgStrokeDistance=round(rnd.uniform(1.3, 1.6), 2), activityTrainingLoad=round(elapsed / 60 * rnd.uniform(1.3, 1.9), 1),
                 aerobicTrainingEffect=round(rnd.uniform(2.4, 3.6), 1), anaerobicTrainingEffect=round(rnd.uniform(0, 1.2), 1),
                 aerobicTrainingEffectMessage="IMPROVING_AEROBIC_BASE_3", trainingEffectLabel="AEROBIC_BASE",
                 unitOfPoolLength="METER", locationName="Eriksdalsbadet" if pool_m == 50 else "Local pool")
        return a

    def run(d, hh, treadmill):
        km = round(rnd.uniform(5, 10), 2)
        speed = rnd.uniform(2.75, 3.15)
        secs = km * 1000 / speed
        hr = rnd.randint(146, 158)
        extra = {} if treadmill else {"elevationGain": float(rnd.randint(20, 90)), "elevationLoss": float(rnd.randint(20, 90)),
                                      "minElevation": 12.0, "maxElevation": 48.0, "minTemperature": 1.0, "maxTemperature": 4.0}
        a = base(d, hh, 0, "treadmill_running" if treadmill else "running", "Treadmill Running" if treadmill else "Stockholm Running",
                 secs, distance=km * 1000, averageSpeed=round(speed, 3), maxSpeed=round(speed * 1.25, 3),
                 avgGradeAdjustedSpeed=round(speed * 1.01, 3), averageHR=hr, maxHR=hr + 20, steps=int(secs * 2.8),
                 averageRunningCadenceInStepsPerMinute=round(rnd.uniform(166, 176), 1), maxRunningCadenceInStepsPerMinute=186.0,
                 avgStrideLength=round(rnd.uniform(105, 118), 1), avgGroundContactTime=round(rnd.uniform(235, 260), 1),
                 avgVerticalOscillation=round(rnd.uniform(7.5, 9.5), 1), avgVerticalRatio=round(rnd.uniform(7.5, 9), 1),
                 activityTrainingLoad=round(secs / 60 * rnd.uniform(1.6, 2.2), 1), aerobicTrainingEffect=round(rnd.uniform(2.8, 3.9), 1),
                 anaerobicTrainingEffect=round(rnd.uniform(0.3, 1.5), 1), trainingEffectLabel="TEMPO",
                 hrTimeInZone_1=60.0, hrTimeInZone_2=900.0, hrTimeInZone_3=1500.0, hrTimeInZone_4=600.0, hrTimeInZone_5=60.0,
                 lapCount=int(km), **extra)
        a["fastestSplit_1000"] = round(1000 / (speed * 1.1), 1)
        a["fastestSplit_5000"] = round(5000 / (speed * 1.03), 1)
        return a

    def bike(d, hh, mins, hard=False):
        secs = mins * 60
        spd = rnd.uniform(7.2, 8.4)
        return base(d, hh, 0, "indoor_cycling", "Indoor Cycling", secs, distance=round(spd * secs, 1), averageSpeed=round(spd, 3),
                    maxSpeed=round(spd * 1.4, 3), averageHR=rnd.randint(132, 150), maxHR=rnd.randint(158, 172),
                    avgPower=float(rnd.randint(150, 200)), maxPower=float(rnd.randint(300, 420)), normPower=float(rnd.randint(165, 215)),
                    activityTrainingLoad=round(mins * rnd.uniform(1.4, 2.0), 1),
                    aerobicTrainingEffect=3.2 if hard else round(rnd.uniform(2.0, 2.8), 1), anaerobicTrainingEffect=0.4,
                    trainingEffectLabel="TEMPO" if hard else "AEROBIC_BASE", locationName=None,
                    powerTimeInZone_1=120.0, powerTimeInZone_2=900.0, powerTimeInZone_3=600.0)

    def walk(d, hh):
        km = round(rnd.uniform(3, 7), 2)
        secs = km * 1000 / 1.45
        return base(d, hh, 0, "walking", "Walking", secs, distance=km * 1000, averageSpeed=1.45, maxSpeed=2.1,
                    averageHR=rnd.randint(98, 112), maxHR=rnd.randint(120, 135), steps=int(km * 1300),
                    activityTrainingLoad=round(secs / 60 * 0.35, 1), aerobicTrainingEffect=1.1, anaerobicTrainingEffect=0.0)

    def climb(d):
        secs = rnd.randint(5400, 6600)
        return base(d, 18, 0, "bouldering", "Climbing", secs, averageHR=rnd.randint(110, 125), maxHR=rnd.randint(150, 165),
                    activityTrainingLoad=round(secs / 60 * 0.9, 1), aerobicTrainingEffect=round(rnd.uniform(1.5, 2.3), 1),
                    anaerobicTrainingEffect=round(rnd.uniform(0.5, 1.8), 1), locationName="Klätterverket")

    strength_acts = []
    for i, d in enumerate(dates):
        wd = d.weekday()
        week = i // 7
        if d > TODAY or rnd.random() < 0.07:
            continue
        if wd == 0:
            strength_acts.append((strength(d, 6, "Upper Body"), "Upper A"))
            if rnd.random() < 0.4:
                bike(d, 7, rnd.choice([30, 35, 45]), hard=rnd.random() < 0.3)
        elif wd == 1:
            strength_acts.append((strength(d, 6, "Lower Body"), "Lower"))
            swim(d, 25)
        elif wd == 2:
            climb(d) if d != TODAY else None
        elif wd == 3:
            swim(d, 50 if week % 2 == 0 else 25)
        elif wd == 4:
            strength_acts.append((strength(d, 6, "Upper Body"), "Upper B"))
            if rnd.random() < 0.3:
                bike(d, 7, 35, hard=True)
        elif wd == 5 and rnd.random() < 0.85:
            run(d, 9, treadmill=(d.month in (11, 12, 1, 2, 3, 4)))
        elif wd == 6:
            (walk(d, 10) if rnd.random() < 0.5 else climb(d))
    # today: a short morning climb so "Today" has a workout, plus the watch has already synced it
    climb_today = base(TODAY, 7, 0, "bouldering", "Climbing", 5700, averageHR=118, maxHR=158, activityTrainingLoad=88.0,
                       aerobicTrainingEffect=2.1, anaerobicTrainingEffect=1.2, locationName="Klätterverket")
    acts.sort(key=lambda a: a["startTimeLocal"], reverse=True)

    # ---------- Hevy block ----------
    T = {  # id: [title, primary muscle, helper muscles, start kg, kg gained per session, reps]
        "bench": ["Bench Press (Barbell)", "chest", ["triceps", "shoulders"], 70, 0.6, 6],
        "ohp": ["Overhead Press (Barbell)", "shoulders", ["triceps"], 42, 0.3, 6],
        "row": ["Bent Over Row (Barbell)", "upper_back", ["lats", "biceps"], 60, 0.7, 8],
        "pulldown": ["Lat Pulldown (Cable)", "lats", ["biceps"], 55, 0.4, 10],
        "curl": ["Bicep Curl (Dumbbell)", "biceps", ["forearms"], 14, 0.1, 10],
        "squat": ["Squat (Barbell)", "quadriceps", ["glutes", "hamstrings"], 80, 1.0, 5],
        "rdl": ["Romanian Deadlift (Barbell)", "hamstrings", ["glutes", "lower_back"], 90, 0.7, 8],
        "calf": ["Standing Calf Raise", "calves", [], 60, 0.4, 14],
        "crunch": ["Cable Crunch", "abdominals", [], 40, 0.3, 15],
    }
    routines = {"Upper A": ["bench", "row", "ohp", "curl"], "Upper B": ["ohp", "pulldown", "bench", "curl"],
                "Lower": ["squat", "rdl", "calf", "crunch"]}
    templates = {f"fx-{k}": {"title": v[0], "primary": v[1], "secondary": v[2]} for k, v in T.items()}
    workouts = []

    def hevy_workout(n, title, start_utc, end_utc):
        exs = []
        for tid in routines[title]:
            name, _, _, base_kg, gain, reps = T[tid]
            work = round((base_kg + gain * n + rnd.uniform(-1, 1)) / 2.5) * 2.5
            sets = [{"type": "warmup", "kg": round(work * 0.6 / 2.5) * 2.5, "reps": 8, "rpe": None}]
            for k in range(3):
                sets.append({"type": "normal", "kg": work, "reps": max(3, reps - (1 if k == 2 else 0) + rnd.randint(-1, 1)),
                             "rpe": 8 if k else 7})
            exs.append({"templateId": f"fx-{tid}", "title": name, "sets": sets})
        return {"id": f"fx-w{n}", "title": title, "start": start_utc.isoformat().replace("+00:00", "Z"),
                "end": end_utc.isoformat().replace("+00:00", "Z"), "exercises": exs}

    for n, (a, title) in enumerate(sorted(strength_acts, key=lambda p: p[0]["startTimeLocal"])):
        if rnd.random() < 0.12:
            continue  # watch recorded it, Hevy did not
        s = datetime.fromtimestamp(a["beginTimestamp"] / 1000, timezone.utc) + timedelta(minutes=2)
        workouts.append(hevy_workout(n, title, s, s + timedelta(seconds=a["duration"] - 120)))
    gap_day = TODAY - timedelta(days=11)  # a lift the watch missed (a Hevy-only workout)
    s = datetime(gap_day.year, gap_day.month, gap_day.day, 17, 0, tzinfo=timezone.utc)
    workouts.append(hevy_workout(900, "Lower", s, s + timedelta(minutes=55)))
    workouts.sort(key=lambda w: w["start"], reverse=True)
    hevy = {"workouts": workouts, "templates": templates}

    # ---------- the rest ----------
    last_sync = ms(datetime(2026, 12, 2, 9, 12, 0, tzinfo=timezone.utc))
    hr_series = [[ms(datetime(2026, 12, 2, 0, 0, tzinfo=timezone.utc)) + 900000 * k, 52 + (k * 7) % 40] for k in range(37)]
    return {
        "generatedAt": GENERATED_UTC.isoformat(timespec="seconds"),
        "fullAt": TODAY.isoformat(), "historyDays": DAYS, "timezone": "Europe/Stockholm",
        "units": "metric", "timeFormat": "24",
        "days": days, "activities": acts,
        "intraday": {"date": TODAY.isoformat(), "hr": hr_series, "bodyBattery": [], "rhr7dayAvg": 51},
        "lastSync": last_sync,
        "fitnessAge": {"fitnessAge": 31.4, "chronologicalAge": 34, "previousFitnessAge": 31.9,
                       "components": {"vigorousDaysAvg": {"value": 4.2}, "vigorousMinutesAvg": {"value": 190},
                                      "rhr": {"value": 51}, "bmi": {"value": 24.1, "targetValue": 23.4}}},
        "hrZones": [
            {"sport": "DEFAULT", "trainingMethod": "HR_RESERVE", "restingHeartRateUsed": 50, "maxHeartRateUsed": 194,
             "zone1Floor": 108, "zone2Floor": 122, "zone3Floor": 137, "zone4Floor": 151, "zone5Floor": 165},
            {"sport": "RUNNING", "trainingMethod": "HR_RESERVE", "restingHeartRateUsed": 50, "maxHeartRateUsed": 194,
             "zone1Floor": 108, "zone2Floor": 122, "zone3Floor": 137, "zone4Floor": 151, "zone5Floor": 165},
        ],
        "errors": ["weight: HttpError: temporary failure in the fixture"],
        "hevy": hevy,
    }


# ---------- variants: the same synthetic data with parts taken away ----------
# Used by tests/test_summarize.py to prove the summary copes with what real accounts lack (no weigh-ins, no swims, a
# short history...). Each function edits the data in place; apply with `variant(data, name)`.
def _drop_acts(data, test):
    data["activities"] = [a for a in data["activities"] if not test(a)]


def _v_no_weight(d):
    for row in d["days"]:
        for k in ("weightKg", "bmi", "bodyFat", "muscleMassKg"):
            row.pop(k, None)


def _v_no_swims(d):
    _drop_acts(d, lambda a: "swim" in a["type"])


def _v_no_running(d):
    _drop_acts(d, lambda a: "run" in a["type"])


def _v_short_history(d):  # 20 days of days and the activities inside them
    d["days"] = d["days"][-20:]
    first = d["days"][0]["date"]
    _drop_acts(d, lambda a: a["startTimeLocal"][:10] < first)
    d["hevy"]["workouts"] = [w for w in d["hevy"]["workouts"] if w["start"][:10] >= first]


def _v_missing_hrv_sleep(d):  # every other day has no HRV, and no sleep for two of three nights
    for i, row in enumerate(d["days"]):
        if i % 2:
            row.pop("hrv", None)
        if i % 3:
            row.pop("sleep", None)


def _v_no_hevy(d):
    d.pop("hevy", None)


def _v_no_heart_rate(d):  # activities without heart rate (watch worn loosely, or no strap)
    for a in d["activities"]:
        for k in ("averageHR", "maxHR"):
            a.pop(k, None)
    for row in d["days"]:
        row["rhr"] = None


def _v_no_activities(d):
    d["activities"] = []


def _v_no_days(d):
    d["days"] = []


def _v_bare(d):  # only dates: what a failed download could leave behind
    d["days"] = [{"date": r["date"]} for r in d["days"]]
    d["activities"] = [{k: v for k, v in a.items() if k in ("activityId", "startTimeLocal", "type")} for a in d["activities"]]
    d.pop("hevy", None)
    d["fitnessAge"] = None
    d["hrZones"] = None


VARIANTS = {
    "no-weight": _v_no_weight, "no-swims": _v_no_swims, "no-running": _v_no_running, "short-history": _v_short_history,
    "missing-hrv-sleep": _v_missing_hrv_sleep, "no-hevy": _v_no_hevy, "no-heart-rate": _v_no_heart_rate,
    "no-activities": _v_no_activities, "no-days": _v_no_days, "bare": _v_bare,
}


def variant(data: dict, name: str) -> dict:
    """Apply a named variant to `data` (in place) and return it."""
    VARIANTS[name](data)
    return data


def write_site_copy(src: Path | None, dest: Path, data: dict) -> None:
    import encrypt  # fetch/encrypt.py

    if dest.exists():
        shutil.rmtree(dest)
    if src is not None:
        shutil.copytree(src, dest, ignore=shutil.ignore_patterns("data.enc", "data.json"))
    else:
        dest.mkdir(parents=True)
    encrypt.ITERATIONS = TEST_ITERATIONS  # fast unlock; the number travels inside data.enc
    blob = encrypt.encrypt(json.dumps(data, separators=(",", ":")).encode("utf-8"), PASSPHRASE)
    assert blob["iter"] == TEST_ITERATIONS, "encrypt.encrypt no longer honours encrypt.ITERATIONS"
    (dest / "data.enc").write_text(json.dumps(blob), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--json", help="write the plain fixture JSON here (outside the repo)")
    ap.add_argument("--site-copy", help="write data.enc into this (scratch) folder; with --site-src the built app is copied there first")
    ap.add_argument("--variant", choices=sorted(VARIANTS), help="take parts away (see VARIANTS), e.g. no-swims")
    ap.add_argument("--with-summary", action="store_true", help="also add the derived `summary` block (as the real pipeline does) for the rebuilt app")
    ap.add_argument("--site-src", default=None, help="optional: a built app folder (app/dist) to copy into --site-copy first")
    args = ap.parse_args()
    data = build()
    if args.variant:
        variant(data, args.variant)
    if args.with_summary:
        from summarize import summarise  # fetch/summarize.py
        data["summary"] = summarise(data, "2026-12-02")
    if args.json:
        Path(args.json).write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    if args.site_copy:
        dest = Path(args.site_copy).resolve()
        if REPO in dest.parents or dest == REPO:
            sys.exit("Refusing to write the encrypted fixture inside the repository.")
        write_site_copy(Path(args.site_src) if args.site_src else None, dest, data)
    print(f"fixture: {len(data['days'])} days, {len(data['activities'])} activities, {len((data.get('hevy') or {}).get('workouts') or [])} hevy workouts")


if __name__ == "__main__":
    main()
