import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import verdict as v  # noqa: E402

B, I, A = "below range", "in range", "above range"


class VerdictRuleTests(unittest.TestCase):
    """One test per rule in verdict.RULES, plus ordering and missing data."""

    def check(self, rule, level, hrv, rhr, sleep, load):
        out = v.verdict(hrv, rhr, sleep, load)
        self.assertEqual((out["rule"], out["level"]), (rule, level), out)
        self.assertTrue(out["text"].endswith("."))

    def test_hrv_and_rhr(self):
        self.check("hrv_rhr", "easy", B, A, I, "usual")
        self.assertEqual(v.verdict(B, A, I, "usual")["text"], "HRV is below your range and resting heart rate is up. Take it easy.")

    def test_hrv_and_sleep(self):
        self.check("hrv_sleep", "easy", B, I, B, "usual")

    def test_rhr_and_sleep(self):
        self.check("rhr_sleep", "easy", I, A, B, "usual")

    def test_hrv_and_heavy_load(self):
        self.check("hrv_load", "easy", B, I, I, "heavy")

    def test_hrv_alone(self):
        self.check("hrv", "steady", B, I, I, "usual")

    def test_rhr_alone(self):
        self.check("rhr", "steady", I, A, I, "usual")

    def test_sleep_alone(self):
        self.check("sleep", "steady", I, I, B, "usual")

    def test_heavy_load_alone(self):
        self.check("load_heavy", "steady", I, I, I, "heavy")

    def test_fresh(self):
        self.check("fresh", "go", I, I, I, "light")
        self.check("fresh", "go", A, B, A, "light")  # a LOW resting HR is no reason to hold back

    def test_normal(self):
        self.check("normal", "go", I, I, I, "usual")

    def test_light_load_with_poor_recovery_is_not_fresh(self):
        self.check("sleep", "steady", I, I, B, "light")

    def test_first_match_wins(self):
        self.check("hrv_rhr", "easy", B, A, B, "heavy")

    def test_missing_facts_never_match(self):
        self.check("hrv", "steady", B, I, None, None)
        self.check("normal", "go", I, I, None, None)

    def test_not_enough_data(self):
        for facts in ((None, None, None, None), (B, None, None, None), (None, None, None, "heavy")):
            out = v.verdict(*facts)
            self.assertEqual((out["rule"], out["level"]), ("not_enough_data", "unknown"))

    def test_every_rule_has_a_test_here(self):
        ids = {r[0] for r in v.RULES}
        covered = {"hrv_rhr", "hrv_sleep", "rhr_sleep", "hrv_load", "hrv", "rhr", "sleep", "load_heavy", "fresh", "normal"}
        self.assertEqual(ids, covered)

    def test_levels_are_known(self):
        self.assertTrue({r[2] for r in v.RULES} <= {"go", "steady", "easy"})

    def test_text_follows_the_style_rules(self):
        for r in v.RULES:
            self.assertNotRegex(r[3], r"[:;!\u2014\u2013]|\bbut\b", r[0])


if __name__ == "__main__":
    unittest.main()
