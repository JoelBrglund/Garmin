"""Small helpers shared by the summary calculations: missing-value handling, statistics, dates, activity classes.

Everything here is pure (no network, no files). Ports of the removed browser module site/js/util.js. Missing values are None, never NaN.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from zoneinfo import ZoneInfo


def nz(v) -> bool:
    """True when v is a real number (not None, not NaN)."""
    if v is None or isinstance(v, bool):
        return False
    if isinstance(v, float) and math.isnan(v):
        return False
    return isinstance(v, (int, float))


def f(v, default=0):
    """JS-style `v || 0`: a missing, zero or NaN value becomes the default."""
    return v if nz(v) and v != 0 else default


def r(v, digits=1):
    """Round for output: None for missing, NaN or infinite values; whole numbers stay ints."""
    if not nz(v) or (isinstance(v, float) and math.isinf(v)):
        return None
    out = round(float(v), digits)
    return int(out) if digits <= 0 else out


def num(v, digits=0) -> str:
    """Format like the browser's num(): en-GB, thousands comma, halves round up. '–' for missing."""
    if not nz(v):
        return "–"
    d = Decimal(repr(float(v))).quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP)
    s = f"{d:,.{digits}f}"
    return "0" if s in ("-0",) else s


def avg(vals):
    v = [x for x in vals if nz(x)]
    return sum(v) / len(v) if v else None


def median(vals):
    v = sorted(x for x in vals if nz(x))
    return (v[(len(v) - 1) // 2] + v[len(v) // 2]) / 2 if v else None


def sd_pop(vals):
    """Population standard deviation; None with fewer than 2 values."""
    v = [x for x in vals if nz(x)]
    if len(v) < 2:
        return None
    m = sum(v) / len(v)
    return math.sqrt(sum((x - m) ** 2 for x in v) / len(v))


def judge(cur, prev, tol, relative=True, lower_is_better=False) -> str:
    """Compare a recent value with an earlier one: 'up' (better), 'down' (worse) or 'flat'."""
    if relative:
        change = (cur - prev) / prev if prev else (0 if cur == prev else math.copysign(math.inf, cur - prev))
    else:
        change = cur - prev
    better = -change if lower_is_better else change
    return "up" if better > tol else "down" if better < -tol else "flat"


# ---- dates (all dates are 'YYYY-MM-DD' strings) -------------------------------------------------------------------
def ordinal(s: str) -> int:
    return date.fromisoformat(s[:10]).toordinal()


def days_before(day: str, d: str) -> int:
    """Days from d to day (positive = d is in the past)."""
    return ordinal(day) - ordinal(d)


def add_days(s: str, n: int) -> str:
    return (date.fromisoformat(s) + timedelta(days=n)).isoformat()


def monday_of(s: str) -> str:
    d = date.fromisoformat(s)
    return (d - timedelta(days=d.weekday())).isoformat()


def in_window(day, items, get, lo, hi):
    """Items whose date lies lo (inclusive) to hi (exclusive) days before `day`."""
    return [x for x in items if lo <= days_before(day, get(x)) < hi]


def act_date(a) -> str:
    return str(a.get("startTimeLocal") or "")[:10]


# ---- activity classes (ports of util.js) --------------------------------------------------------------------------
def _type(a) -> str:
    return str(a.get("type") or "")


def is_strength(a) -> bool:
    return _type(a) == "strength_training"


def is_swim(a) -> bool:
    return "swim" in _type(a)


def is_run(a) -> bool:  # run, walk or hike
    t = _type(a)
    return "run" in t or "walk" in t or "hik" in t


def is_ride(a) -> bool:
    t = _type(a)
    return "cycl" in t or "bik" in t or "ride" in t


def is_real_run(a) -> bool:
    return "run" in _type(a) and f(a.get("distance")) > 0


def act_time(a) -> float:
    """Seconds. Swims count the whole session (elapsed time), rests included."""
    v = (f(a.get("elapsedDuration"), None) or a.get("duration")) if is_swim(a) else a.get("duration")
    return v if nz(v) else 0


def kind_of(a) -> str:
    if is_strength(a):
        return "strength"
    if is_swim(a):
        return "swim"
    if "run" in _type(a):
        return "run"
    if is_ride(a):
        return "ride"
    return "other"


def has_day_data(d) -> bool:
    return nz(d.get("rhr")) or bool(d.get("hrv")) or bool(d.get("sleep")) or nz(d.get("steps"))


def hevy_ms(iso: str) -> float:
    return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).timestamp() * 1000


@dataclass
class Ctx:
    """The loaded data plus things worked out once: the latest day with data, Hevy links and caches."""
    data: dict
    days: list
    acts: list
    hevy: dict | None
    tz: ZoneInfo
    today: str                      # local calendar day (week boundaries)
    day: str | None                 # latest day that has data
    link: dict = field(default_factory=dict)        # activityId -> linked Hevy workout
    matched: set = field(default_factory=set)       # ids of Hevy workouts linked to a Garmin session
    cache: dict = field(default_factory=dict)

    def hevy_date(self, w) -> str:
        return datetime.fromtimestamp(hevy_ms(w["start"]) / 1000, self.tz).date().isoformat()
