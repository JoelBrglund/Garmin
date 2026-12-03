import functools
import http.server
import io
import json
import os
import sys
import tempfile
import threading
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import date, timedelta
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fetch"))
import encrypt  # noqa: E402
import fetch_garmin as fg  # noqa: E402

TODAY = date(2026, 12, 3)


def iso(d):
    return d.isoformat()


class HelperTests(unittest.TestCase):
    def test_g(self):
        d = {"a": {"b": 5, "n": None}, "z": 0}
        self.assertEqual(fg.g(d, "a", "b"), 5)
        self.assertIsNone(fg.g(d, "a", "n"))
        self.assertEqual(fg.g(d, "a", "n", default=7), 7)
        self.assertEqual(fg.g(d, "z"), 0)
        self.assertIsNone(fg.g(d, "a", "b", "c"))  # 5 is not a dict
        self.assertIsNone(fg.g(None, "a"))

    def test_to_ms(self):
        self.assertIsNone(fg.to_ms(None))
        self.assertEqual(fg.to_ms(1700000000000), 1700000000000)
        self.assertEqual(fg.to_ms(1.5), 1.5)
        self.assertEqual(fg.to_ms("1970-01-01T00:00:01"), 1000)
        self.assertEqual(fg.to_ms("1970-01-01 00:00:01"), 1000)
        self.assertIsNone(fg.to_ms("not a date"))

    def test_series(self):
        self.assertEqual(fg.series(None), [])
        out = fg.series([[1000, 60], [2000, None], [3000, -1], [4000, 0, "extra"], ["1970-01-01T00:00:05", 7]])
        self.assertEqual(out, [[1000, 60], [4000, 0], [5000, 7]])

    def test_chunks(self):
        pieces = list(fg.chunks(date(2026, 1, 1), date(2026, 1, 10), 4))
        self.assertEqual(pieces, [(date(2026, 1, 1), date(2026, 1, 4)), (date(2026, 1, 5), date(2026, 1, 8)),
                                  (date(2026, 1, 9), date(2026, 1, 10))])
        self.assertEqual(list(fg.chunks(date(2026, 1, 2), date(2026, 1, 1), 4)), [])


class RetryTests(unittest.TestCase):
    def test_is_temporary(self):
        for code, want in ((429, True), (500, True), (503, True), (401, False), (403, False), (400, False)):
            e = _http_error(code)
            self.assertEqual(fg.is_temporary(e), want, code)
        self.assertTrue(fg.is_temporary(ConnectionError("down")))
        self.assertTrue(fg.is_temporary(TimeoutError()))
        for e in (KeyError("k"), ValueError("v"), TypeError("t"), AttributeError("a")):
            self.assertFalse(fg.is_temporary(e))

    def test_with_retries_succeeds_after_failures(self):
        calls = []

        def fn():
            calls.append(1)
            if len(calls) < 3:
                raise ConnectionError("blip")
            return "ok"

        with mock.patch.object(fg.time, "sleep") as sl, redirect_stderr(io.StringIO()):
            self.assertEqual(fg.with_retries(fn, "x"), "ok")
        self.assertEqual([c.args[0] for c in sl.call_args_list], [5, 10])

    def test_with_retries_gives_up(self):
        def fn():
            raise ConnectionError("down")

        with mock.patch.object(fg.time, "sleep") as sl, redirect_stderr(io.StringIO()):
            with self.assertRaises(ConnectionError):
                fg.with_retries(fn, "x")
        self.assertEqual([c.args[0] for c in sl.call_args_list], [5, 10, 20])

    def test_with_retries_no_retry_for_permanent(self):
        calls = []

        def fn():
            calls.append(1)
            raise _http_error(401)

        with mock.patch.object(fg.time, "sleep") as sl:
            with self.assertRaises(fg.HttpError):
                fg.with_retries(fn, "x")
        self.assertEqual(len(calls), 1)
        sl.assert_not_called()


def _http_error(code):
    """Build an HttpError without depending on its constructor signature."""
    e = fg.HttpError.__new__(fg.HttpError)
    e.status_code = code
    return e


class FullFetchReasonTests(unittest.TestCase):
    def prev(self, **over):
        p = {"days": [{"date": "2026-12-01"}], "activities": [], "historyDays": fg.HISTORY_DAYS,
             "fullAt": iso(TODAY - timedelta(days=1)), "generatedAt": f"{iso(TODAY - timedelta(days=1))}T10:00:00+00:00"}
        p.update(over)
        return p

    def reason(self, prev, **env):
        with mock.patch.dict(os.environ, env, clear=False):
            if "FULL_FETCH" not in env:
                os.environ.pop("FULL_FETCH", None)
            return fg.full_fetch_reason(prev, TODAY)

    def test_incremental(self):
        self.assertIsNone(self.reason(self.prev()))

    def test_forced(self):
        self.assertEqual(self.reason(self.prev(), FULL_FETCH="1"), "requested")

    def test_no_previous(self):
        self.assertEqual(self.reason(None), "no previous data")
        self.assertEqual(self.reason({}), "no previous data")
        self.assertEqual(self.reason(self.prev(days=[])), "no previous data")
        self.assertEqual(self.reason(self.prev(activities=None)), "no previous data")

    def test_history_changed(self):
        self.assertEqual(self.reason(self.prev(historyDays=fg.HISTORY_DAYS - 1)), "history length changed")
        p = self.prev()
        del p["historyDays"]
        self.assertEqual(self.reason(p), "history length changed")

    def test_no_timestamps(self):
        p = self.prev()
        del p["fullAt"]
        self.assertEqual(self.reason(p), "previous data has no timestamps")
        self.assertEqual(self.reason(self.prev(generatedAt="garbage")), "previous data has no timestamps")
        self.assertEqual(self.reason(self.prev(fullAt=None)), "previous data has no timestamps")

    def test_weekly_refresh(self):
        p = self.prev(fullAt=iso(TODAY - timedelta(days=fg.FULL_REFRESH_DAYS)))
        self.assertEqual(self.reason(p), "weekly safety refresh")
        p = self.prev(fullAt=iso(TODAY - timedelta(days=fg.FULL_REFRESH_DAYS - 1)))
        self.assertIsNone(self.reason(p))

    def test_gap(self):
        limit = fg.INCREMENTAL_DAYS - 3
        p = self.prev(generatedAt=f"{iso(TODAY - timedelta(days=limit + 1))}T00:00:00+00:00")
        self.assertEqual(self.reason(p), "gap since the last run")
        p = self.prev(generatedAt=f"{iso(TODAY - timedelta(days=limit))}T00:00:00+00:00")
        self.assertIsNone(self.reason(p))


class MergeTests(unittest.TestCase):
    HS = date(2026, 1, 1)

    def test_merge_days(self):
        prev = [{"date": "2025-12-31", "steps": 1},  # older than history: dropped
                {"date": "2026-01-01", "steps": 2},
                {"date": "2026-11-20", "steps": 3, "sleep": {"score": 70}, "hrv": {"avg": 40}}]
        new = {"2026-11-20": {"date": "2026-11-20", "steps": 9, "sleep": {"score": 85}},
               "2026-12-03": {"date": "2026-12-03", "steps": 5}}
        out = fg.merge_days(prev, new, self.HS)
        self.assertEqual(sorted(out), ["2026-01-01", "2026-11-20", "2026-12-03"])
        self.assertEqual(out["2026-01-01"]["steps"], 2)  # old kept
        self.assertEqual(out["2026-11-20"]["steps"], 9)  # window laid over old row
        self.assertEqual(out["2026-11-20"]["sleep"]["score"], 85)
        self.assertEqual(out["2026-11-20"]["hrv"], {"avg": 40})  # failed type keeps previous value
        self.assertEqual(out["2026-12-03"]["steps"], 5)

    def test_merge_days_does_not_mutate_inputs(self):
        prev = [{"date": "2026-11-20", "steps": 3}]
        fg.merge_days(prev, {"2026-11-20": {"date": "2026-11-20", "steps": 9}}, self.HS)
        self.assertEqual(prev[0]["steps"], 3)

    @staticmethod
    def act(i, day, **kw):
        return {"activityId": i, "startTimeLocal": f"{day} 08:00:00", **kw}

    def test_merge_activities_old_kept_window_replaced(self):
        ws = date(2026, 11, 20)
        prev = [self.act(1, "2026-03-01", name="old"), self.act(2, "2026-11-25", name="stale"),
                self.act(3, "2025-12-31", name="too old")]
        new = [self.act(2, "2026-11-25", name="fresh"), self.act(4, "2026-12-01", name="new")]
        out = {a["activityId"]: a["name"] for a in fg.merge_activities(prev, new, self.HS, ws, False)}
        self.assertEqual(out, {1: "old", 2: "fresh", 4: "new"})

    def test_merge_activities_deleted_in_window_disappears(self):
        ws = date(2026, 11, 20)
        prev = [self.act(2, "2026-11-25", name="gone")]
        self.assertEqual(fg.merge_activities(prev, [], self.HS, ws, False), [])

    def test_merge_activities_no_duplicates(self):
        ws = date(2026, 11, 20)
        prev = [self.act(2, "2026-11-25", name="a")]
        new = [self.act(2, "2026-11-25", name="b")]
        out = fg.merge_activities(prev, new, self.HS, ws, False)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["name"], "b")

    def test_merge_activities_failure_keeps_recent(self):
        ws = date(2026, 11, 20)
        prev = [self.act(2, "2026-11-25", name="recent"), self.act(1, "2026-03-01", name="old")]
        out = fg.merge_activities(prev, [], self.HS, ws, True)
        self.assertEqual({a["activityId"] for a in out}, {1, 2})

    def test_merge_activities_without_id(self):
        ws = date(2026, 11, 20)
        prev = [{"startTimeLocal": "2026-03-01 08:00:00", "name": "noid-old"}]
        new = [{"startTimeLocal": "2026-12-01 08:00:00", "name": "noid-new"}, self.act(5, "2026-12-02")]
        out = fg.merge_activities(prev, new, self.HS, ws, False)
        self.assertEqual(sorted(a.get("name", "") for a in out), ["", "noid-new"])  # old id-less dropped, new kept


class RowTests(unittest.TestCase):
    def test_daily_row(self):
        row = fg.daily_row({
            "calendarDate": "2026-12-01",
            "movement": {"steps": {"value": 8000, "goal": 10000, "distanceInMeters": 6000}},
            "heartRate": {"restingValue": 48, "minValue": 40, "maxValue": 150},
            "stress": {"avgLevel": 25, "restDurationInMillis": 60000},
            "bodyBattery": {"maxValue": 90, "activityEvents": [{"eventType": "SLEEP", "durationInMillis": 120000}]},
        })
        self.assertEqual((row["date"], row["steps"], row["stepGoal"], row["distance"], row["rhr"]),
                         ("2026-12-01", 8000, 10000, 6000, 48))
        self.assertEqual(row["stressSeconds"]["rest"], 60)
        self.assertEqual(row["bbEvents"][0]["minutes"], 2)
        self.assertIsNone(row["kcalTotal"])

    def test_daily_row_empty(self):
        row = fg.daily_row({"calendarDate": "2026-12-01"})
        self.assertIsNone(row["steps"])
        self.assertIsNone(row["stressSeconds"])
        self.assertEqual(row["bbEvents"], [])

    def test_sleep_row(self):
        row = fg.sleep_row({
            "sleepTimeSeconds": 28000, "deepSleepSeconds": 5000, "avgHeartRate": 50,
            "sleepScores": {"overall": {"value": 82, "qualifierKey": "GOOD"}, "rem": {"value": 70, "qualifierKey": "FAIR"}},
            "sleepScoreInsight": "x", "sleepNeed": {"actual": 480},
        })
        self.assertEqual((row["score"], row["quality"], row["total"], row["deep"], row["needMinutes"]),
                         (82, "GOOD", 28000, 5000, 480))
        self.assertEqual(row["factors"], {"rem": {"value": 70, "quality": "FAIR"}})
        self.assertEqual(row["insight"], "x")

    def test_hrv_row(self):
        row = fg.hrv_row({"lastNightAvg": 45, "weeklyAvg": 44, "status": "BALANCED",
                          "baseline": {"balancedLow": 38, "balancedUpper": 52, "lowUpper": 37}})
        self.assertEqual((row["avg"], row["weekly"], row["low"], row["high"], row["lowUpper"]), (45, 44, 38, 52, 37))
        self.assertIsNone(fg.hrv_row({})["low"])

    def test_activity_row_drops_private_and_nested(self):
        row = fg.activity_row({
            "activityId": 1, "activityName": "Swim", "distance": 1500.5, "calories": None,
            "ownerId": 99, "ownerFullName": "Some One", "ownerProfileImageUrlSmall": "u",
            "startLatitude": 1.0, "startLongitude": 2.0, "endLatitude": 3.0, "endLongitude": 4.0,
            "activityUUID": {"uuid": "x"}, "userProfileId": 5, "privacy": {"typeKey": "private"},
            "activityType": {"typeKey": "lap_swimming"}, "splits": [1, 2],
            "summarizedExerciseSets": [{"category": "BENCH_PRESS", "sets": 3}],
        })
        self.assertEqual(row["type"], "lap_swimming")
        self.assertEqual(row["activityId"], 1)
        self.assertEqual(row["distance"], 1500.5)
        self.assertEqual(row["exerciseSets"], [{"category": "BENCH_PRESS", "sets": 3}])
        for bad in ("ownerId", "ownerFullName", "ownerProfileImageUrlSmall", "startLatitude", "startLongitude",
                    "endLatitude", "endLongitude", "activityUUID", "userProfileId", "privacy", "activityType",
                    "splits", "calories", "summarizedExerciseSets"):
            self.assertNotIn(bad, row)
        self.assertEqual(fg.activity_row({"activityId": 2})["type"], "other")


class LoadPreviousTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name) / "data" / "data.json"
        self.out.parent.mkdir()
        p = mock.patch.object(fg, "OUT_FILE", self.out)
        p.start()
        self.addCleanup(p.stop)

    def test_local_file(self):
        self.out.write_text(json.dumps({"days": [1]}), encoding="utf-8")
        self.assertEqual(fg.load_previous(), {"days": [1]})

    def test_corrupt_file_returns_none_without_content(self):
        self.out.write_text('{"secret health": 123, broken', encoding="utf-8")
        err = io.StringIO()
        with redirect_stderr(err):
            self.assertIsNone(fg.load_previous())
        self.assertIn("JSONDecodeError", err.getvalue())
        self.assertNotIn("secret health", err.getvalue())

    def test_nothing_available(self):
        with mock.patch.dict(os.environ, {"DASHBOARD_PASSPHRASE": ""}):
            self.assertIsNone(fg.load_previous())


class FakeGarmin:
    """Stand-in for GarminPersonalApiClient with a switchable data revision and failures."""

    calls: list = []
    revision = {"v": 70}
    fail: set = set()

    class Tok:
        access_token = "x"

    class Auth:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            pass

        def obtain_token(self, k):
            return FakeGarmin.Tok()

    class Client:
        def __init__(self, token):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            pass

        def get_user_profile_settings(self):
            return {"timeZone": "UTC"}

        def get_daily_summaries(self, a, b):
            FakeGarmin.calls.append(("daily", a, b))
            return {"data": [{"calendarDate": iso(a + timedelta(i)), "movement": {"steps": {"value": 1000}}}
                             for i in range((b - a).days + 1)]}

        def get_daily_sleep_summaries(self, a, b):
            FakeGarmin.calls.append(("sleep", a, b))
            if "sleep" in FakeGarmin.fail:
                raise ValueError("boom")
            return [{"calendarDate": iso(a + timedelta(i)), "sleepTimeSeconds": 25000,
                     "sleepScores": {"overall": {"value": FakeGarmin.revision["v"]}}}
                    for i in range((b - a).days + 1)]

        def get_daily_hrv_summaries(self, a, b):
            FakeGarmin.calls.append(("hrv", a, b))
            return {"hrvSummaries": []}

        def get_weight_measurements(self, a, b):
            return {}

        def search_activities(self, start, limit, start_date, end_date):
            FakeGarmin.calls.append(("act", start, start_date))
            today = date.today()
            acts = [{"activityId": i, "startTimeLocal": f"{iso(today - timedelta(days=i * 3))} 08:00:00",
                     "activityType": {"typeKey": "running"}, "duration": 1800, "beginTimestamp": 0,
                     "name": f"v{FakeGarmin.revision['v']}"} for i in range(120)]
            acts = [a for a in acts if iso(start_date) <= a["startTimeLocal"][:10]]
            return acts[start:start + limit]

        def get_daily_heart_rate(self, d):
            return {"heartRateValues": [[1700000000000, 60]]}

        def get_daily_body_battery(self, a, b):
            return []

        def get_fitness_age(self, d):
            return None

        def get_heart_rate_zones(self):
            return None


class EndToEndTests(unittest.TestCase):
    PASSPHRASE = "test passphrase 1234"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        FakeGarmin.calls = []
        FakeGarmin.revision = {"v": 70}
        FakeGarmin.fail = set()
        env = {k: v for k, v in os.environ.items() if k not in ("FULL_FETCH", "DASHBOARD_PASSPHRASE")}
        patches = [
            mock.patch.dict(os.environ, env, clear=True),
            mock.patch.object(fg, "PersonalApiAuthenticator", FakeGarmin.Auth),
            mock.patch.object(fg, "GarminPersonalApiClient", FakeGarmin.Client),
            mock.patch.object(fg, "load_api_key", lambda: "fake-key"),
            mock.patch.object(fg.fetch_hevy, "fetch", lambda since: None),
            mock.patch.object(fg, "REPO", self.tmp),
            mock.patch.object(fg, "OUT_FILE", self.tmp / "data" / "data.json"),
            mock.patch.object(fg, "PREVIOUS_DATA_URL", ""),
            mock.patch.object(fg.time, "sleep", lambda s: None),
            mock.patch.object(encrypt, "ITERATIONS", 1000),
        ]
        for p in patches:
            p.start()
            self.addCleanup(p.stop)
        self.today = date.today()

    def run_main(self):
        FakeGarmin.calls.clear()
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            fg.main()
        return json.loads(fg.OUT_FILE.read_text())

    def edit_saved(self, **changes):
        d = json.loads(fg.OUT_FILE.read_text())
        d.update(changes)
        fg.OUT_FILE.write_text(json.dumps(d))

    def daily_range(self):
        return [c for c in FakeGarmin.calls if c[0] == "daily"]

    def test_full_then_incremental_scenarios(self):
        d1 = self.run_main()
        self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.HISTORY_DAYS - 1))
        self.assertEqual(len(d1["days"]), fg.HISTORY_DAYS)
        self.assertEqual(d1["errors"], [])
        self.assertEqual(d1["lastSync"], 1700000000000)

        d2 = self.run_main()  # incremental: only the window is downloaded
        self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.INCREMENTAL_DAYS - 1))
        self.assertEqual((len(d2["days"]), len(d2["activities"])), (len(d1["days"]), len(d1["activities"])))
        self.assertEqual(d2["fullAt"], d1["fullAt"])

        FakeGarmin.revision["v"] = 85  # Garmin revised recent data
        d3 = self.run_main()
        by_day = {x["date"]: x for x in d3["days"]}
        self.assertEqual(by_day[iso(self.today)]["sleep"]["score"], 85)
        self.assertEqual(by_day[iso(self.today - timedelta(days=100))]["sleep"]["score"], 70)
        names = {a["activityId"]: a["name"] for a in d3["activities"]}
        self.assertEqual((names[0], names[30]), ("v85", "v70"))
        self.assertEqual(len({a["activityId"] for a in d3["activities"]}), len(d3["activities"]))

        FakeGarmin.fail.add("sleep")  # a failing data type keeps previous values
        FakeGarmin.revision["v"] = 99
        d4 = self.run_main()
        self.assertEqual({x["date"]: x for x in d4["days"]}[iso(self.today)]["sleep"]["score"], 85)
        self.assertTrue(any(e.startswith("sleep") for e in d4["errors"]))
        FakeGarmin.fail.clear()

        self.edit_saved(generatedAt=f"{iso(self.today - timedelta(days=20))}T00:00:00+00:00")  # gap -> full
        self.run_main()
        self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.HISTORY_DAYS - 1))

        self.edit_saved(fullAt=iso(self.today - timedelta(days=8)))  # weekly refresh -> full
        d6 = self.run_main()
        self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.HISTORY_DAYS - 1))
        self.assertEqual(d6["fullAt"], iso(self.today))

        with mock.patch.dict(os.environ, {"FULL_FETCH": "1"}):  # forced
            self.run_main()
        self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.HISTORY_DAYS - 1))

    def test_summary_is_written_and_a_failing_summary_never_fails_the_run(self):
        d = self.run_main()
        self.assertEqual(d["summary"]["version"], 1)
        self.assertEqual(d["summary"]["as_of"], d["days"][-1]["date"])
        with mock.patch.object(fg.summarize, "summarise", side_effect=RuntimeError("boom")):
            d = self.run_main()
        self.assertIsNone(d["summary"])
        self.assertTrue(d["days"])  # the raw data is still saved

    def test_previous_data_from_http(self):
        self.run_main()
        good = fg.OUT_FILE.read_bytes()
        fg.OUT_FILE.unlink()
        srv_dir = self.tmp / "srv"
        srv_dir.mkdir()
        (srv_dir / "data.enc").write_text(json.dumps(encrypt.encrypt(good, self.PASSPHRASE)))
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(srv_dir))
        handler.log_message = lambda *a, **k: None
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)
        url = f"http://127.0.0.1:{srv.server_port}/data.enc"
        with mock.patch.object(fg, "PREVIOUS_DATA_URL", url):
            with mock.patch.dict(os.environ, {"DASHBOARD_PASSPHRASE": self.PASSPHRASE}):
                self.run_main()
                self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.INCREMENTAL_DAYS - 1))
            fg.OUT_FILE.unlink()
            with mock.patch.dict(os.environ, {"DASHBOARD_PASSPHRASE": "wrong wrong wrong"}):
                self.run_main()  # wrong passphrase -> full download, no crash
                self.assertEqual(self.daily_range()[0][1], self.today - timedelta(days=fg.HISTORY_DAYS - 1))

    def test_nothing_written_to_repo(self):
        self.run_main()
        self.assertTrue(str(fg.OUT_FILE).startswith(str(self.tmp)))


if __name__ == "__main__":
    unittest.main()
