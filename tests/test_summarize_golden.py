"""The Python summary must give the same numbers the old browser code did, on the same synthetic fixture.

tests/fixtures/golden_js.json is FROZEN: it was generated once from the old browser code (the JS modules and
make_golden.mjs were removed after the cutover, they are in git history, before the cleanup commit). Internal
(unrounded) values are compared tightly; the rounded public summary is checked against the same numbers.
"""
import json
import math
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "fetch"))
import calc_fitness as fit  # noqa: E402
import calc_recovery as rec  # noqa: E402
import calc_strength as st  # noqa: E402
import summarize  # noqa: E402

GOLD = json.loads((ROOT / "tests" / "fixtures" / "golden_js.json").read_text(encoding="utf-8"))
FIXTURE = json.loads((ROOT / "tests" / "fixtures" / "data.json").read_text(encoding="utf-8"))


def same(tc, py, js, path="", skip=()):
    """Every key the JS result has must exist in the Python result and agree (Python may have more)."""
    if isinstance(js, dict):
        tc.assertIsInstance(py, dict, path)
        for k, v in js.items():
            if k in skip or v is None and k not in py:
                continue
            tc.assertIn(k, py, f"{path}.{k}")
            same(tc, py[k], v, f"{path}.{k}", skip)
    elif isinstance(js, list):
        tc.assertEqual(len(py), len(js), f"{path} length")
        for i, (a, b) in enumerate(zip(py, js)):
            same(tc, a, b, f"{path}[{i}]", skip)
    elif isinstance(js, (int, float)) and not isinstance(js, bool):
        tc.assertIsNotNone(py, path)
        tc.assertTrue(math.isclose(py, js, rel_tol=1e-9, abs_tol=1e-9), f"{path}: {py} != {js}")
    else:
        tc.assertEqual(py, js, path)


class GoldenTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ctx = summarize._ctx(json.loads(json.dumps(FIXTURE)), GOLD["today"])
        cls.summary = summarize.summarise(json.loads(json.dumps(FIXTURE)), GOLD["today"])

    def test_latest_day(self):
        self.assertEqual(self.ctx.day, GOLD["latest"])
        self.assertEqual(self.summary["as_of"], GOLD["latest"])

    def test_vo2_and_efficiency(self):
        for day, g in GOLD["days"].items():
            for kind, key in (("run", "vo2Run"), ("swim", "vo2Swim")):
                same(self, fit.vo2_summary(self.ctx, kind, day), g[key], f"{day} {key}", skip=("kind",))
            same(self, fit.run_efficiency(self.ctx, day), g["runEfficiency"], f"{day} efficiency")

    def test_training_status(self):
        for day, g in GOLD["days"].items():
            same(self, fit.training_status(self.ctx, day), g["trainingStatus"], f"{day} status")

    def test_gym_status(self):
        for day, g in GOLD["days"].items():
            same(self, st.gym_status(self.ctx, day), g["gymStatus"], f"{day} gym")

    def test_freshness(self):
        for day, g in GOLD["days"].items():
            got = st.freshness(self.ctx, day)
            self.assertEqual([(x["key"], x["days_since"], x["fresh"]) for x in got], [(x["key"], x["days"], x["fresh"]) for x in g["freshness"]])

    def test_hevy_links_and_stats(self):
        h = GOLD["hevy"]
        self.assertEqual(sorted((str(a), w["id"]) for a, w in self.ctx.link.items()), sorted((str(a), w) for a, w in h["links"]))
        self.assertEqual(sorted(self.ctx.matched), sorted(h["matched"]))
        for w in FIXTURE["hevy"]["workouts"]:
            g = h["stats"][w["id"]]
            s = st.hevy_stats(w)
            self.assertEqual((s["sets"], s["exercises"]), (g["sets"], g["exercises"]))
            self.assertAlmostEqual(s["volume"], g["volume"], places=6)
            self.assertEqual(st.hevy_load(w), g["load"])
            self.assertEqual(self.ctx.hevy_date(w), g["date"])

    def test_events_and_loads(self):
        h = GOLD["hevy"]
        got = [{"date": e["date"], "load": e["load"], "activityId": e["a"]["activityId"] if e["a"] else None,
                "workoutId": e["w"]["id"] if e["w"] else None} for e in st.strength_events(self.ctx)]
        same(self, got, h["events"], "events")
        same(self, st.load_events(self.ctx), h["loadEvents"], "loadEvents")

    def test_lifts_and_records(self):
        h = GOLD["hevy"]
        same(self, st.lift_history(self.ctx), h["liftHistory"], "liftHistory")
        same(self, st.recent_prs(self.ctx), h["prs"], "prs")

    def test_after_lifting_comparisons(self):
        got = st.strength_swim_link(self.ctx)
        self.assertEqual(len(got), len(GOLD["hevy"]["swimLink"]))
        for p, j in zip(got, GOLD["hevy"]["swimLink"]):
            self.assertEqual((p["label"], p["n_after"], p["n_other"], p["enough_data"], p["lower_is_better"]),
                             (j["label"], len(j["a"]), len(j["b"]), j["ok"], j["lowerBetter"]))
            self.assertAlmostEqual(p["mean_after"], j["ma"], delta=6e-4)
            self.assertAlmostEqual(p["mean_other"], j["mb"], delta=6e-4)

    def test_weekly_tables(self):
        w = GOLD["weekly"]
        weeks = self.summary["activities"]["weeks"]
        self.assertEqual([x["week_start"] for x in weeks], [x["s"] for x in w["load"]])
        for got, load, secs, dist in zip(weeks, w["load"], w["seconds"], w["distance"]):
            self.assertAlmostEqual(got["load"], load["v"], places=1)
            self.assertAlmostEqual(got["seconds"], secs["v"], delta=0.5)
            self.assertAlmostEqual(got["distance_m"], dist["v"], delta=0.5)

    def test_recovery_facts_match_old_readiness_inputs(self):
        """HRV 3-night average and baseline, sleep average and the load fraction are the old readiness numbers."""
        import re
        for day, g in GOLD["days"].items():
            rd = {p["key"]: p for p in g["readiness"]["parts"]}
            r = rec.recovery_for(self.ctx, day)
            if "hrv" in rd:
                m = re.match(r"(\d+) ms \(3-night avg\) vs (\d+) usual", rd["hrv"]["detail"])
                self.assertEqual(round(r["hrv"]["avg_3night"]), int(m[1]), day)
                self.assertEqual(round(r["hrv"]["baseline_mean"]), int(m[2]), day)
            if "sleep" in rd:
                self.assertEqual(round(r["sleep"]["avg_score_3night"]), int(rd["sleep"]["value"]["n"].replace(",", "")), day)
            if "load" in rd:
                self.assertAlmostEqual(r["load"]["ratio"], float(rd["load"]["value"]["n"]), places=2, msg=day)
            # Resting HR: the old score used a 42-day baseline, the new fact uses 30 days like the Today tile (util.baseline).
            self.assertAlmostEqual(r["resting_hr"]["baseline_mean"], g["rhrBaseline30"], places=1, msg=day)

    def test_public_summary_is_the_rounded_internal_numbers(self):
        day = GOLD["latest"]
        g = GOLD["days"][day]
        s = self.summary
        self.assertEqual(s["training"]["status"]["key"], g["trainingStatus"]["key"])
        self.assertEqual(s["training"]["status"]["reason"], g["trainingStatus"]["reason"])
        self.assertAlmostEqual(s["training"]["load"]["ratio"], g["trainingStatus"]["ratio"], places=2)
        self.assertAlmostEqual(s["training"]["load"]["total_7d"], g["trainingStatus"]["totalLoad7"], places=1)
        self.assertAlmostEqual(s["fitness"]["vo2_run"]["value"], g["vo2Run"]["value"], places=1)
        self.assertAlmostEqual(s["fitness"]["vo2_swim"]["value"], g["vo2Swim"]["value"], places=1)
        self.assertEqual(s["fitness"]["vo2_swim"]["pool_m"], g["vo2Swim"]["pool"])
        self.assertAlmostEqual(s["fitness"]["run_efficiency"]["value"], g["runEfficiency"]["value"], places=3)
        self.assertEqual(s["strength"]["gym_status"]["key"], g["gymStatus"]["key"])
        self.assertEqual(len(s["fitness"]["vo2_run"]["points"]), len(g["vo2Run"]["all"]))

    def test_summary_is_json_safe(self):
        text = json.dumps(self.summary, allow_nan=False)
        self.assertNotIn("NaN", text)
        self.assertEqual(self.summary["errors"], [])


if __name__ == "__main__":
    unittest.main()
