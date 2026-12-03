"""The one-line recovery verdict: a short table of rules, first match wins.

Input: the four status words from the recovery facts (see calc_recovery.py):
  hrv   'below range' | 'in range' | 'above range' | None     (HRV 3-night average against the personal band)
  rhr   'below range' | 'in range' | 'above range' | None     (today's resting heart rate against its baseline band)
  sleep 'below range' | 'in range' | 'above range' | None     (last night's score and length against need)
  load  'light' | 'usual' | 'heavy' | None                    (recent load against your usual load)
A missing fact (None) never matches a rule that asks for it.

Levels: 'go' (train as planned), 'steady' (keep it controlled), 'easy' (take it easy), 'unknown' (not enough data).
This is the only place the wording and the rules live; tests/test_verdict.py has one test per rule.
"""
from __future__ import annotations

MIN_FACTS = 2  # fewer known facts than this and no verdict is given


def _bad_hrv(f):
    return f["hrv"] == "below range"


def _bad_rhr(f):
    return f["rhr"] == "above range"


def _bad_sleep(f):
    return f["sleep"] == "below range"


# (rule id, test on the facts, level, text). First match wins.
RULES = (
    ("hrv_rhr", lambda f: _bad_hrv(f) and _bad_rhr(f), "easy",
     "HRV is below your range and resting heart rate is up. Take it easy."),
    ("hrv_sleep", lambda f: _bad_hrv(f) and _bad_sleep(f), "easy",
     "HRV is below your range and you slept poorly. Take it easy."),
    ("rhr_sleep", lambda f: _bad_rhr(f) and _bad_sleep(f), "easy",
     "Resting heart rate is up and you slept poorly. Take it easy."),
    ("hrv_load", lambda f: _bad_hrv(f) and f["load"] == "heavy", "easy",
     "HRV is below your range after heavy training. Take it easy."),
    ("hrv", _bad_hrv, "steady",
     "HRV is below your range. Keep today lighter than planned."),
    ("rhr", _bad_rhr, "steady",
     "Resting heart rate is higher than usual. Keep today controlled."),
    ("sleep", _bad_sleep, "steady",
     "You slept poorly. Keep today controlled."),
    ("load_heavy", lambda f: f["load"] == "heavy", "steady",
     "Recent training was heavier than usual. Do not add more."),
    ("fresh", lambda f: f["load"] == "light" and f["hrv"] in ("in range", "above range")
     and f["rhr"] != "above range" and f["sleep"] != "below range", "go",
     "You are recovered and training was light. Good day for a hard session."),
    ("normal", lambda f: True, "go",
     "Recovery looks normal. Train as planned."),
)


def verdict(hrv, rhr, sleep, load) -> dict:
    """Pick the first matching rule. Returns {'rule', 'level', 'text'}."""
    facts = {"hrv": hrv, "rhr": rhr, "sleep": sleep, "load": load}
    if sum(v is not None for v in facts.values()) < MIN_FACTS:
        return {"rule": "not_enough_data", "level": "unknown", "text": "Not enough recovery data yet."}
    for rule, test, level, text in RULES:
        if test(facts):
            return {"rule": rule, "level": level, "text": text}
    raise AssertionError("the last rule always matches")  # pragma: no cover
