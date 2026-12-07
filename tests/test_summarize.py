import copy
import io
import json
import random
import statistics
import sys
import unittest
from contextlib import redirect_stderr
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "fetch"))
sys.path.insert(0, str(ROOT / "tools" / "ui"))
import calc_recovery as rec  # noqa: E402
import calc_util as cu  # noqa: E402
import fetch_garmin as fg  # noqa: E402
import make_fixture as mf  # noqa: E402
import summarize  # noqa: E402

TODAY = "2026-12-02"
_BASE = mf.build()


def fixture(variant=None):
    d = copy.deepcopy(_BASE)
    return mf.variant(d, variant) if variant else d


def make_days(n, fn=lambda i: {}, end=TODAY):
    e = date.fromisoformat(end)
    return [{"date": (e - timedelta(days=n - 1 - i)).isoformat(), **fn(i)} for i in range(n)]


def facts(days, activities=None):
    data = {"timezone": "UTC", "days": days, "activities": activities or []}
    return rec.recovery_for(summarize._ctx(data, TODAY), days[-1]["date"])


class UtilTests(unittest.TestCase):
    def test_nz_and_missing(self):
        self.assertFalse(cu.nz(None) or cu.nz(float("nan")) or cu.nz("3") or cu.nz(True))
        self.assertTrue(cu.nz(0) and cu.nz(2.5))
        self.assertIsNone(cu.r(float("nan"))) and self.assertIsNone(cu.r(float("inf")))
        self.assertEqual(cu.r(2.345, 2), 2.35 if round(2.345, 2) == 2.35 else 2.34)

    def test_median_avg_judge(self):
        self.assertEqual(cu.median([3, 1, None, 2, 10]), 2.5)
        self.assertIsNone(cu.median([]))
        self.assertIsNone(cu.avg([None]))
        self.assertEqual(cu.judge(1.1, 1, 0.05), "up")
        self.assertEqual(cu.judge(1.0, 1.2, 0.05, lower_is_better=True), "up")

    def test_num_matches_browser_format(self):
        self.assertEqual(cu.num(1234.5, 0), "1,235")
        self.assertEqual(cu.num(0.125, 2), "0.13")
        self.assertEqual(cu.num(None), "–")


class RecoveryFactsTests(unittest.TestCase):
    def steady(self, n=60, **over):
        return make_days(n, lambda i: {"rhr": 50, "hrv": {"avg": 50}, "sleep": {"score": 80, "total": 28800, "needMinutes": 480}, **over})

    def test_personal_hrv_band_without_garmin_band(self):
        days = self.steady()
        for i, d in enumerate(days[:-3]):
            d["hrv"]["avg"] = 50 + (5 if i % 2 else -5)  # mean 50, SD 5
        for d in days[-3:]:
            d["hrv"]["avg"] = 30
        h = facts(days)["hrv"]
        self.assertEqual(h["baseline_source"], "personal")
        # The baseline is the 42 rows before the day (it includes the two other recent nights, as the old score did).
        prior = [d["hrv"]["avg"] for d in days[-43:-1]]
        mean, sd = statistics.fmean(prior), statistics.pstdev(prior)
        self.assertEqual((h["baseline_low"], h["baseline_high"], h["baseline_days"]), (round(mean - sd, 1), round(mean + sd, 1), 42))
        self.assertEqual((h["avg_3night"], h["last_night"], h["status"]), (30.0, 30, "below range"))

    def test_garmin_band_is_used_when_present(self):
        days = self.steady()
        days[-1]["hrv"].update(low=40, high=60, status="BALANCED")
        h = facts(days)["hrv"]
        self.assertEqual((h["baseline_source"], h["baseline_low"], h["baseline_high"], h["status"]), ("garmin", 40, 60, "in range"))
        days[-1]["hrv"]["avg"] = days[-2]["hrv"]["avg"] = days[-3]["hrv"]["avg"] = 70
        self.assertEqual(facts(days)["hrv"]["status"], "above range")

    def test_garmin_band_from_a_few_days_ago_but_not_older(self):
        days = self.steady()
        days[-4]["hrv"].update(low=40, high=60)
        self.assertEqual(facts(days)["hrv"]["baseline_source"], "garmin")
        days[-4]["hrv"].pop("low"), days[-4]["hrv"].pop("high")
        days[-12]["hrv"].update(low=40, high=60)
        self.assertEqual(facts(days)["hrv"]["baseline_source"], "personal")

    def test_flat_history_still_gets_a_band(self):  # SD 0 would make a zero-width band
        h = facts(self.steady())["hrv"]
        self.assertEqual((h["baseline_low"], h["baseline_high"], h["status"]), (47.5, 52.5, "in range"))

    def test_resting_hr_status(self):
        days = self.steady()
        for i, d in enumerate(days[:-1]):
            d["rhr"] = 50 + (2 if i % 2 else -2)
        days[-1]["rhr"] = 58
        r = facts(days)["resting_hr"]
        self.assertEqual((r["baseline_mean"], r["baseline_sd"], r["today"], r["diff"], r["status"]), (50.0, 2.0, 58, 8.0, "above range"))
        days[-1]["rhr"] = 44
        self.assertEqual(facts(days)["resting_hr"]["status"], "below range")
        days[-1]["rhr"] = 51
        self.assertEqual(facts(days)["resting_hr"]["status"], "in range")

    def test_sleep_statuses(self):
        days = self.steady()
        s = facts(days)["sleep"]
        self.assertEqual((s["score_status"], s["duration_status"], s["status"], s["duration_pct_of_need"]), ("in range", "in range", "in range", 100))
        days[-1]["sleep"].update(score=55)
        self.assertEqual(facts(days)["sleep"]["status"], "below range")
        days[-1]["sleep"].update(score=92, total=26000)  # 90 % of need: in range
        self.assertEqual(facts(days)["sleep"]["status"], "above range")
        days[-1]["sleep"].update(total=20000)
        s = facts(days)["sleep"]
        self.assertEqual((s["duration_status"], s["status"]), ("below range", "below range"))

    def test_sleep_without_need_or_row(self):
        days = self.steady()
        days[-1]["sleep"].pop("needMinutes")
        s = facts(days)["sleep"]
        self.assertEqual((s["need_s"], s["duration_status"], s["status"]), (None, None, "in range"))
        days[-1].pop("sleep")
        s = facts(days)["sleep"]
        self.assertEqual((s["score"], s["status"]), (None, None))

    def test_load_status(self):
        def act(age, load):
            d = (date.fromisoformat(TODAY) - timedelta(days=age)).isoformat()
            return {"activityId": age, "type": "running", "startTimeLocal": f"{d} 07:00:00", "activityTrainingLoad": load, "duration": 1800}
        days = self.steady()
        usual = [act(a, 50) for a in range(0, 28)]
        self.assertEqual(facts(days, usual)["load"]["status"], "usual")
        self.assertAlmostEqual(facts(days, usual)["load"]["ratio"], 1.0, delta=0.05)
        heavy = usual + [act(0, 300), act(1, 300)]
        self.assertEqual(facts(days, heavy)["load"]["status"], "heavy")
        light = [act(a, 50) for a in range(5, 28)]
        self.assertEqual(facts(days, light)["load"]["status"], "light")
        self.assertIsNone(facts(days, [])["load"]["ratio"])

    def test_verdict_comes_from_the_status_words(self):
        days = self.steady()
        days[-1]["hrv"]["avg"] = days[-2]["hrv"]["avg"] = days[-3]["hrv"]["avg"] = 20
        days[-1]["rhr"] = 70
        v = facts(days)["verdict"]
        self.assertEqual((v["rule"], v["level"]), ("hrv_rhr", "easy"))

    def test_short_history_gives_values_but_no_baselines(self):
        r = facts(self.steady(10))
        self.assertEqual(r["hrv"]["last_night"], 50)
        self.assertIsNone(r["hrv"]["status"])
        self.assertIsNone(r["resting_hr"]["status"])
        self.assertEqual(r["verdict"]["rule"], "not_enough_data")  # only sleep is known

    def test_missing_nights(self):
        days = self.steady()
        for d in days[-3:]:
            d.pop("hrv")
        h = facts(days)["hrv"]
        self.assertEqual((h["last_night"], h["avg_3night"], h["status"]), (None, None, None))


class SummaryTests(unittest.TestCase):
    def test_does_not_change_its_input_and_is_json_safe(self):
        d = fixture()
        before = json.dumps(d, sort_keys=True)
        s = summarize.summarise(d, TODAY)
        self.assertEqual(json.dumps(d, sort_keys=True), before)
        json.dumps(s, allow_nan=False)
        self.assertEqual(s["errors"], [])

    def test_top_level_keys(self):
        s = summarize.summarise(fixture(), TODAY)
        self.assertEqual(set(s), {"version", "as_of", "today", "recovery", "recovery_days", "chart_marks", "sleep_consistency", "training", "fitness", "activities", "strength", "monthly", "errors"})
        self.assertEqual(s["version"], 1)
        self.assertEqual(len(s["recovery_days"]), summarize.RECOVERY_DAYS)
        self.assertEqual(s["recovery_days"][-1]["date"], s["recovery"]["date"])
        self.assertEqual(len(s["activities"]["weeks"]), summarize.WEEKS)
        self.assertEqual(s["activities"]["weeks"][-1]["week_start"], "2026-11-30")

    def test_activity_stats(self):
        d = fixture()
        s = summarize.summarise(d, TODAY)["activities"]["stats"]
        self.assertEqual(len(s), len(d["activities"]))
        swim = next(a for a in d["activities"] if a["type"] == "lap_swimming")
        self.assertAlmostEqual(s[str(swim["activityId"])]["swim_pace_100m_s"], 100 / swim["averageSpeed"], delta=0.1)
        run = next(a for a in d["activities"] if a["type"] == "running")
        self.assertAlmostEqual(s[str(run["activityId"])]["pace_s_per_km"], 1000 / run["averageSpeed"], delta=0.1)
        bike = next(a for a in d["activities"] if a["type"] == "indoor_cycling")
        self.assertIsNotNone(s[str(bike["activityId"])]["speed_kmh"])
        self.assertIsNone(s[str(bike["activityId"])]["pace_s_per_km"])
        linked = [v for v in s.values() if v["hevy"]]
        self.assertTrue(linked and all(v["kind"] == "strength" for v in linked))

    def test_no_weight(self):
        s = summarize.summarise(fixture("no-weight"), TODAY)
        self.assertIsNone(s["fitness"]["weight"])
        self.assertEqual(s["errors"], [])
        self.assertIsNotNone(summarize.summarise(fixture(), TODAY)["fitness"]["weight"]["latest_kg"])

    def test_no_swims(self):
        s = summarize.summarise(fixture("no-swims"), TODAY)
        f = s["fitness"]
        self.assertIsNone(f["last_swim"])
        self.assertEqual((f["vo2_swim"]["value"], f["vo2_swim"]["points"], f["vo2_swim"]["trend"]), (None, [], None))
        self.assertIsNotNone(f["vo2_run"]["value"])
        self.assertEqual(s["errors"], [])

    def test_no_running(self):
        f = summarize.summarise(fixture("no-running"), TODAY)["fitness"]
        self.assertEqual((f["vo2_run"]["value"], f["vo2_run"]["points"]), (None, []))
        self.assertEqual((f["run_efficiency"]["value"], f["run_efficiency"]["trend"]), (None, None))
        self.assertIsNotNone(f["vo2_swim"]["value"])

    def test_short_history(self):
        s = summarize.summarise(fixture("short-history"), TODAY)
        self.assertEqual(s["errors"], [])
        self.assertEqual(s["training"]["status"]["key"], "none")
        self.assertEqual(s["recovery"]["hrv"]["baseline_days"] + s["recovery"]["hrv"]["nights_used"] - 3, s["recovery"]["hrv"]["baseline_days"])
        self.assertLess(s["recovery"]["hrv"]["baseline_days"], 20)
        self.assertEqual(len(s["recovery_days"]), 20)
        self.assertIsNone(s["recovery_days"][0]["hrv"]["baseline_mean"])  # the first day has no history before it
        self.assertEqual(s["strength"]["gym_status"]["key"], "none")

    def test_missing_hrv_and_sleep_days(self):
        s = summarize.summarise(fixture("missing-hrv-sleep"), TODAY)
        self.assertEqual(s["errors"], [])
        self.assertIn(s["recovery"]["verdict"]["level"], {"go", "steady", "easy", "unknown"})

    def test_no_hevy(self):
        s = summarize.summarise(fixture("no-hevy"), TODAY)
        self.assertIsNone(s["strength"])
        self.assertEqual(s["errors"], [])
        self.assertTrue(all(v["hevy"] is None for v in s["activities"]["stats"].values()))
        self.assertIsNotNone(s["recovery"]["load"]["ratio"])  # load still works from Garmin's numbers

    def test_no_heart_rate(self):
        s = summarize.summarise(fixture("no-heart-rate"), TODAY)
        self.assertEqual(s["errors"], [])
        self.assertEqual(s["fitness"]["vo2_run"]["points"], [])
        self.assertIsNone(s["recovery"]["resting_hr"]["today"])

    def test_no_activities_no_days_and_bare(self):
        for name in ("no-activities", "no-days", "bare"):
            s = summarize.summarise(fixture(name), TODAY)
            self.assertEqual(s["errors"], [], name)
            json.dumps(s, allow_nan=False)
        self.assertEqual(summarize.summarise(fixture("no-days"), TODAY)["recovery"], None)
        self.assertEqual(summarize.summarise(fixture("no-activities"), TODAY)["training"]["status"]["key"], "none")

    def test_random_damage_never_raises(self):
        """Delete or null random fields all over the data: the summary may be thinner but must not fail."""
        rnd = random.Random(7)
        for round_ in range(25):
            d = fixture()
            rows = d["days"] + d["activities"] + [w for w in d["hevy"]["workouts"]]
            for row in rnd.sample(rows, len(rows) // 2):
                keys = [k for k in row if k not in ("date", "startTimeLocal", "id", "start", "end")]
                for k in rnd.sample(keys, min(len(keys), 6)):
                    if rnd.random() < 0.5:
                        row.pop(k)
                    else:
                        row[k] = None
            for row in d["days"]:  # and inside the nested hrv / sleep records
                for name in ("hrv", "sleep"):
                    if isinstance(row.get(name), dict):
                        for k in list(row[name]):
                            if rnd.random() < 0.3:
                                row[name][k] = rnd.choice([None, 0, "x" if k == "status" else None])
            s = summarize.summarise(d, TODAY)
            self.assertEqual(s["errors"], [], f"round {round_}")
            json.dumps(s, allow_nan=False)

    def test_one_failing_section_does_not_stop_the_others(self):
        with mock.patch.object(summarize, "_fitness", side_effect=ValueError("secret health detail 123")):
            s = summarize.summarise(fixture(), TODAY)
        self.assertIsNone(s["fitness"])
        self.assertEqual(s["errors"], ["fitness: ValueError"])  # the type only, never the message
        self.assertIsNotNone(s["training"])


class PipelineTests(unittest.TestCase):
    def test_make_summary_success(self):
        s = fg.make_summary(fixture(), date(2026, 12, 2))
        self.assertEqual(s["as_of"], TODAY)

    def test_make_summary_failure_gives_none_and_logs_only_the_type(self):
        err = io.StringIO()
        with mock.patch.object(fg.summarize, "summarise", side_effect=KeyError("secret health detail 123")), redirect_stderr(err):
            self.assertIsNone(fg.make_summary(fixture(), date(2026, 12, 2)))
        self.assertIn("KeyError", err.getvalue())
        self.assertNotIn("secret", err.getvalue())


if __name__ == "__main__":
    unittest.main()
