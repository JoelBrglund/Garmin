import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import calc_sleep as cs  # noqa: E402
import summarize  # noqa: E402
from calc_util import add_days  # noqa: E402


def ms(day, hhmm):
    """A Garmin 'local' timestamp: the wall clock read as UTC."""
    return int(datetime.fromisoformat(f"{day}T{hhmm}:00").replace(tzinfo=timezone.utc).timestamp() * 1000)


def row(day, bed, wake):
    """bed '23:30' is the evening before `day`; '00:30' is just after midnight on `day`."""
    bed_day = day if bed < "12:00" else add_days(day, -1)
    return {"date": day, "sleep": {"start": ms(bed_day, bed), "end": ms(day, wake), "total": 25000}}


def run(beds, wake="07:00"):
    days = [row(add_days("2026-11-01", i), b, wake) for i, b in enumerate(beds)]
    return summarize.summarise({"timezone": "UTC", "days": days}, "2026-12-01")["sleep_consistency"]


class SleepConsistencyTests(unittest.TestCase):
    def test_midnight_wrap(self):
        sc = run(["23:00", "00:30"] * 5)
        self.assertEqual(sc["nights"][1]["bed"], 24 * 60 + 30)
        self.assertEqual(sc["last_14"]["bed_spread"], 45)  # 45 min either side of the middle, not 11 hours
        self.assertEqual(sc["last_14"]["level"], "mixed")
        self.assertEqual(sc["last_14"]["wake_spread"], 0)
        self.assertEqual(sc["last_14"]["wake_median"], 7 * 60)

    def test_steady(self):
        sc = run(["23:00", "23:10", "22:55", "23:05"] * 3)
        self.assertEqual(sc["last_14"]["level"], "steady")
        self.assertEqual(sc["last_14"]["bed_median"], 23 * 60 + 2)  # median of the two middle values 23:00 and 23:05, rounded

    def test_irregular(self):
        self.assertEqual(run(["21:30", "01:30"] * 6)["last_30"]["level"], "irregular")

    def test_level_edges(self):
        self.assertEqual([cs.level_for(x) for x in (None, 0, 29, 30, 60, 61)], [None, "steady", "steady", "mixed", "mixed", "irregular"])

    def test_too_few_nights(self):
        sc = run(["23:00"] * 6)
        for k in ("last_14", "last_30"):
            self.assertEqual(sc[k]["nights"], 6)
            self.assertIsNone(sc[k]["bed_spread"])
            self.assertIsNone(sc[k]["level"])
            self.assertIn("7 nights", sc[k]["reason"])

    def test_nights_without_times_do_not_count(self):
        days = [row(add_days("2026-11-01", i), "23:00", "07:00") for i in range(10)]
        for d in days[:4]:
            d["sleep"]["start"] = None
        sc = summarize.summarise({"timezone": "UTC", "days": days}, "2026-12-01")["sleep_consistency"]
        self.assertEqual(sc["last_30"]["nights"], 6)
        self.assertIsNotNone(sc["last_30"]["reason"])

    def test_windows_differ(self):
        # 16 older irregular nights, then 14 steady ones: the 14-night window is steady, the 30-night one is not
        sc = run(["21:00", "01:00"] * 8 + ["23:00"] * 14)
        self.assertEqual(sc["last_14"]["level"], "steady")
        self.assertNotEqual(sc["last_30"]["level"], "steady")
        self.assertEqual(len(sc["nights"]), 30)

    def test_no_sleep_at_all(self):
        s = summarize.summarise({"timezone": "UTC", "days": [{"date": "2026-11-01", "steps": 5000}]}, "2026-12-01")
        self.assertEqual(s["errors"], [])
        self.assertIsNone(s["sleep_consistency"]["last_14"]["bed_spread"])


if __name__ == "__main__":
    unittest.main()
