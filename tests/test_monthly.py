import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import calc_monthly as mo  # noqa: E402
import summarize  # noqa: E402


def days(start, end, skip=(), **over):
    d, out = date.fromisoformat(start), []
    while d <= date.fromisoformat(end):
        if d.isoformat() not in skip:
            out.append({"date": d.isoformat(), "rhr": 50, "sleep": {"total": 25200, "score": 80}, "hrv": {"avg": 60}, **over})
        d += timedelta(days=1)
    return out


def act(day, load=50, typ="running"):
    return {"startTimeLocal": f"{day} 07:00:00", "type": typ, "duration": 3600, "activityTrainingLoad": load}


def run(ds, acts, today):
    return summarize.summarise({"timezone": "UTC", "days": ds, "activities": acts}, today)["monthly"]


def get(m, key):
    return next(x for x in m["readings"] if x["key"] == key)


class MonthlyTests(unittest.TestCase):
    def test_compares_with_the_month_before(self):
        ds = days("2026-10-01", "2026-10-31", rhr=52) + days("2026-11-01", "2026-12-02", rhr=50)
        m = run(ds, [act("2026-10-05"), act("2026-11-03", 80), act("2026-11-04", 40, "lap_swimming"), act("2026-11-12", 30)], "2026-12-02")
        self.assertEqual((m["month"], m["label"], m["days_with_data"], m["days_in_month"]), ("2026-11", "November", 30, 30))
        w = get(m, "workouts")
        self.assertEqual((w["value"], w["previous"], w["delta"], w["direction"], w["better"]), (3, 1, 2, "up", None))
        r_ = get(m, "rhr")
        self.assertEqual((r_["value"], r_["previous"], r_["delta"], r_["direction"], r_["better"]), (50, 52, -2, "down", False))
        self.assertEqual(get(m, "sleep")["direction"], "flat")
        self.assertEqual(get(m, "load")["value"], 150)
        self.assertEqual(m["sports"], [{"type": "running", "workouts": 2}, {"type": "lap_swimming", "workouts": 1}])
        self.assertEqual(m["best_week"], {"week_start": "2026-11-02", "load": 120, "workouts": 2})
        self.assertNotIn("weight", [x["key"] for x in m["readings"]])

    def test_gaps_lower_the_day_count_and_averages_skip_them(self):
        skip = {f"2026-11-{i:02d}" for i in range(1, 11)}
        m = run(days("2026-11-01", "2026-12-02", skip=skip), [], "2026-12-02")
        self.assertEqual(m["days_with_data"], 20)
        self.assertEqual(get(m, "hrv")["value"], 60)

    def test_no_previous_month(self):
        m = run(days("2026-11-01", "2026-12-02"), [act("2026-11-03")], "2026-12-02")
        r_ = get(m, "rhr")
        self.assertEqual((r_["value"], r_["previous"], r_["delta"], r_["direction"]), (50, None, None, None))
        self.assertIsNone(get(m, "workouts")["previous"])

    def test_too_little_data(self):
        m = run(days("2026-11-25", "2026-12-02"), [], "2026-12-02")
        self.assertEqual(m["reason"], "Fewer than 7 days with data")
        self.assertNotIn("readings", m)

    def test_year_boundary(self):
        self.assertEqual(mo.month_before("2027-01"), "2026-12")
        self.assertEqual(mo.month_before("2026-12"), "2026-11")
        ds = days("2026-11-01", "2026-11-30", hrv={"avg": 50}) + days("2026-12-01", "2027-01-02", hrv={"avg": 60})
        m = run(ds, [], "2027-01-02")
        self.assertEqual((m["month"], m["label"], m["days_in_month"]), ("2026-12", "December", 31))
        h = get(m, "hrv")
        self.assertEqual((h["value"], h["previous"], h["delta"], h["direction"], h["better"]), (60, 50, 10, "up", True))

    def test_marker_uses_last_reading_of_month(self):
        ds = days("2026-10-01", "2026-12-02")
        for d in ds:
            d["weightKg"] = 80 if d["date"] < "2026-11-15" else 78.5
        w = get(run(ds, [], "2026-12-02"), "weight")
        self.assertEqual((w["value"], w["previous"], w["delta"], w["direction"], w["better"]), (78.5, 80, -1.5, "down", None))


if __name__ == "__main__":
    unittest.main()
