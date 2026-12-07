import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import calc_recovery as rec  # noqa: E402


def facts(hrv=55, rhr=50, score=75, pct=100, ratio=0.95):
    return (
        {"avg_3night": hrv, "baseline_low": 44, "baseline_high": 66},
        {"today": rhr, "baseline_low": 48, "baseline_high": 54},
        {"score": score, "duration_pct_of_need": pct},
        {"ratio": ratio},
    )


def score(level="go", **kw):
    return rec.readiness(*facts(**kw), level)["score"]


class ReadinessTests(unittest.TestCase):
    def test_good_is_a_continuous_position(self):
        g = rec._good
        self.assertEqual(g(70, 44, 66), 1.0)
        self.assertEqual(g(55, 44, 66), 0.85)
        self.assertEqual(g(44, 44, 66), 0.7)
        self.assertEqual(g(33, 44, 66), 0.35)
        self.assertEqual(g(0, 44, 66), 0.0)
        self.assertEqual(g(46, 48, 54, higher_is_better=False), 1.0)  # resting HR: lower is better
        self.assertEqual(g(54, 48, 54, higher_is_better=False), 0.7)
        self.assertIsNone(g(None, 44, 66))
        self.assertIsNone(g(5, 10, 10))

    def test_each_factor_moves_the_score(self):
        base = score()
        self.assertGreater(score(hrv=66), base)
        self.assertLess(score(hrv=46), base)
        self.assertGreater(score(rhr=48), base)
        self.assertLess(score(rhr=53), base)
        self.assertGreater(score(score=90, pct=115), base)
        self.assertLess(score(score=62, pct=88), base)
        self.assertGreater(score(ratio=0.6), base)
        self.assertLess(score(ratio=1.15), base)

    def test_all_best_is_100(self):
        self.assertEqual(score(hrv=70, rhr=40, score=95, pct=120, ratio=0.3), 100)

    def test_missing_fact_scales_the_rest(self):
        hrv, rhr, sl, ld = facts(hrv=70, rhr=40, score=95, pct=120, ratio=None)
        self.assertEqual(rec.readiness(hrv, rhr, sl, ld, "go")["score"], 100)  # three perfect facts still give 100

    def test_too_few_facts_is_null(self):
        none = {"avg_3night": None, "baseline_low": None, "baseline_high": None}
        out = rec.readiness(none, {"today": None, "baseline_low": None, "baseline_high": None},
                            {"score": 80, "duration_pct_of_need": None}, {"ratio": None}, "go")
        self.assertIsNone(out["score"])

    def test_clamped_into_the_level_band(self):
        self.assertEqual(score("easy", hrv=70, rhr=40, score=95, pct=120, ratio=0.3), 39)
        self.assertEqual(score("steady", hrv=70, rhr=40, score=95, pct=120, ratio=0.3), 69)
        self.assertEqual(score("steady", hrv=0, rhr=80, score=0, pct=0, ratio=3), 40)
        self.assertEqual(score("go", hrv=0, rhr=80, score=0, pct=0, ratio=3), 70)
        self.assertEqual(score("easy", hrv=0, rhr=80, score=0, pct=0, ratio=3), 0)

    def test_unknown_level_is_null(self):
        self.assertEqual(rec.readiness(*facts(), "unknown"), {"score": None, "level": "unknown"})


if __name__ == "__main__":
    unittest.main()
