import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "fetch"))
sys.path.insert(0, str(ROOT))
import summarize  # noqa: E402
from tests.test_summarize import TODAY, fixture, make_days  # noqa: E402


def run(days, acts=()):
    return summarize.summarise({"timezone": "UTC", "days": days, "activities": list(acts)}, TODAY)["chart_marks"]


def act(day, load):
    return {"activityId": day, "startTimeLocal": f"{day} 08:00:00", "activityType": {"typeKey": "running"}, "duration": 3600,
            "distance": 8000, "activityTrainingLoad": load}


def sleep(total_h, score=75):
    return {"sleep": {"total": int(total_h * 3600), "needMinutes": 480, "score": score}}


class ChartMarksTests(unittest.TestCase):
    def test_hard_day_and_nothing_else(self):
        days = make_days(40, lambda i: sleep(8))
        acts = [act(d["date"], 50) for d in days[:-1]] + [act(days[-1]["date"], 100)]  # usual 50, last day exactly 2 x
        self.assertEqual(run(days, acts), [{"date": days[-1]["date"], "kind": "hard"}])

    def test_just_under_twice_is_not_hard(self):
        days = make_days(40, lambda i: sleep(8))
        acts = [act(d["date"], 50) for d in days[:-1]] + [act(days[-1]["date"], 90)]
        self.assertEqual(run(days, acts), [])

    def test_needs_history_and_a_usual_load(self):
        short = make_days(20, lambda i: sleep(8))
        self.assertEqual(run(short, [act(short[-1]["date"], 200)]), [])
        long = make_days(40, lambda i: sleep(8))
        self.assertEqual(run(long, [act(long[-1]["date"], 200)]), [])  # no usual load to compare with

    def test_poor_sleep_by_length_or_score(self):
        kinds = [sleep(8), sleep(5.5), sleep(8, score=50), sleep(7, score=65), {}]  # 8 h fine; 5.5 h is 69 %; score 50; 7 h is 88 %; no sleep
        days = make_days(5, lambda i: kinds[i])
        self.assertEqual([m["date"] for m in run(days)], [days[1]["date"], days[2]["date"]])
        self.assertEqual({m["kind"] for m in run(days)}, {"poor_sleep"})

    def test_fixture_stays_calm(self):
        s = summarize.summarise(fixture(), TODAY)
        marks = s["chart_marks"]
        self.assertEqual({m["kind"] for m in marks}, {"hard", "poor_sleep"})
        self.assertLessEqual(len({m["date"] for m in marks}), 90 // 4)
        self.assertEqual([m["date"] for m in marks], sorted(m["date"] for m in marks))

    def test_no_days(self):
        self.assertEqual(summarize.summarise(fixture("no-days"), TODAY)["chart_marks"], [])
