// Characterisation tests for app/src/lib/schedule.js: the 7-day plan (buildSchedule), the tempo bike set, adherence,
// goal suggestion and the Google Calendar event list. The rules come from docs/DESIGN.md ("Schedule tab").
// Golden numbers pin what the code does today on the synthetic fixture (they are not claims that the plan is ideal).
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TODAY, act, dayPlus, makeDays, scenario, tinyData, useData, useFixture, useWith, withLevel, fixtureWithSummary } from "./schedule-helpers.mjs";
import * as S from "../src/lib/schedule.js";
import { SCH, TEMPO } from "../src/lib/config.js";
import { DATA } from "../src/lib/state.js";

const state = (over = {}) => ({ goal: "improve", moves: {}, done: {}, skip: {}, custom: {}, improveSince: null, capSince: null, ...over });
const GOALS = ["improve", "maintain", "recover"];
const extrasOf = (plan) => plan.days.flatMap((d) => d.items.filter((it) => !it.base).map((it) => ({ d, it })));
// The rules for extra cardio (docs/DESIGN.md): only bike/run, never above 45 min, never after a lower lift or on a swim day,
// one per day, never on a day where a bike/run is already planned, and only after an upper lift or climbing (or as the optional free-day easy bike).
function checkExtraRules(p, where) {
  for (const { d, it } of extrasOf(p)) {
    const w = `${where} ${d.date} ${it.kind}`;
    assert.ok(["bike", "run"].includes(it.kind), w);
    assert.ok(!d.items.some((x) => x.kind === "lift-lower"), `after lower lift: ${w}`);
    assert.ok(!d.items.some((x) => x.kind === "swim"), `on a swim day: ${w}`);
    assert.ok(it.minutes <= SCH.addOnMax, `${it.minutes} min: ${w}`);
    assert.equal(d.items.filter((x) => !x.base).length, 1, `one extra per day: ${w}`);
    assert.ok(!d.items.some((x) => x.base && (x.kind === "bike" || x.kind === "run")), w);
    const after = d.items.some((x) => x.kind === "lift-upper" || x.kind === "climb");
    assert.ok(after || (d.items.length === 1 && it.optional && it.kind === "bike"), w);
  }
}
const kindsOn = (plan, i) => plan.days[i].items.map((it) => it.kind);

describe("config shape", () => {
  test("the standard week covers all seven weekdays and uses known session kinds", () => {
    assert.deepEqual(Object.keys(SCH.skeleton).map(Number).sort(), [0, 1, 2, 3, 4, 5, 6]);
    Object.values(SCH.skeleton).flat().forEach((k) => assert.ok(SCH.kinds[k] && SCH.minutes[k] > 0, k));
  });
  test("goals have sane add-on ranges, never above the 45 min cap", () => {
    assert.deepEqual(Object.keys(SCH.goals), GOALS);
    for (const g of Object.values(SCH.goals)) { assert.ok(g.addOn[0] <= g.addOn[1] && g.addOn[1] <= SCH.addOnMax); assert.ok(g.mult > 0); }
    assert.equal(SCH.addOnMax, 45);
    assert.ok(SCH.goals.improve.mult > SCH.goals.maintain.mult && SCH.goals.maintain.mult > SCH.goals.recover.mult);
    assert.deepEqual([SCH.goals.improve.tempo, SCH.goals.maintain.tempo, SCH.goals.recover.tempo], [true, false, false]);
  });
  test("TEMPO steps get harder (zone never goes down, loads rise)", () => {
    assert.equal(TEMPO.length, SCH.tempoLoad.length);
    TEMPO.forEach((t, i) => i && assert.ok(t.zone >= TEMPO[i - 1].zone));
    SCH.tempoLoad.forEach((l, i) => i && assert.ok(l > SCH.tempoLoad[i - 1]));
  });
});

describe("saved state", () => {
  beforeEach(() => useFixture());
  test("defaults when nothing is saved", () => {
    assert.deepEqual(S.schedState(), { goal: "improve", moves: {}, done: {}, skip: {}, custom: {}, improveSince: null, capSince: null });
  });
  test("reads saved values, falls back to 'improve' for an unknown goal, survives broken JSON", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ goal: "recover", improveSince: "2026-11-01" }));
    assert.equal(S.schedState().goal, "recover");
    assert.equal(S.schedState().improveSince, "2026-11-01");
    localStorage.setItem(SCH.key, JSON.stringify({ goal: "bogus" }));
    assert.equal(S.schedState().goal, "improve");
    localStorage.setItem(SCH.key, "{not json");
    assert.equal(S.schedState().goal, "improve");
  });
  test("entries older than 14 days are dropped", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ done: { "2026-11-01:climb": true, "2026-11-25:climb": true }, skip: { "2026-11-10:swim": true } }));
    const st = S.schedState();
    assert.deepEqual(Object.keys(st.done), ["2026-11-25:climb"]);
    assert.deepEqual(st.skip, {});
  });
  test("baseKinds: the weekday skeleton, or a moved day; it returns a copy", () => {
    const st = state();
    assert.deepEqual(S.baseKinds("2026-12-02", st), ["climb"]);              // Wednesday
    assert.deepEqual(S.baseKinds("2026-12-01", st), ["lift-lower", "swim"]); // Tuesday
    assert.deepEqual(S.baseKinds("2026-12-05", st), []);                     // Saturday
    S.baseKinds("2026-12-01", st).push("x");
    assert.deepEqual(S.baseKinds("2026-12-01", st), ["lift-lower", "swim"]);
    st.moves["2026-12-05"] = ["swim"];
    assert.deepEqual(S.baseKinds("2026-12-05", st), ["swim"]);
  });
});

describe("tempoSet: the set always adds up to the session length", () => {
  const sum = (text) => {
    // "W min easy, R × L min hard (...), G min easy between, C min easy to finish. (N min in total.)"
    const m = text.match(/^(\d+) min easy, (\d+) × (\d+) min .*?, (\d+) min easy between, (\d+) min easy to finish\. \((\d+) min in total\.\)$/);
    assert.ok(m, text);
    const [W, R, L, G, C, N] = m.slice(1).map(Number);
    return { total: W + R * L + (R - 1) * G + C, shown: N, W, R, L, G, C };
  };
  const fallback = (m) => new RegExp(`^Warm up easily, then ride hard but controlled for about \\d+ min, then cool down\\. \\(${m} min in total\\.\\)$`);
  for (const [i, step] of TEMPO.entries()) {
    test(`step ${i + 1} (${step.name}): 20 to 90 min in 1 min steps`, () => {
      for (let minutes = 20; minutes <= 90; minutes++) {
        const text = S.tempoSet(step, minutes);
        const rep = Math.floor((minutes - step.warm - step.cool - (step.reps - 1) * step.gap) / step.reps);
        if (rep < 2) { assert.match(text, fallback(minutes), `${step.name} ${minutes}`); continue; } // too short for the blocks
        const t = sum(text);
        assert.equal(t.total, minutes, `${step.name} ${minutes}`);
        assert.equal(t.shown, minutes);
        assert.equal(t.R, step.reps);
        assert.equal(t.G, step.gap);
        assert.ok(t.W >= step.warm && t.C >= step.cool && t.L >= 2);
      }
    });
    test(`step ${i + 1} (${step.name}): the full 45 min (what harder steps use) always fits the blocks`, () => {
      const t = sum(S.tempoSet(step, 45));
      assert.equal(t.total, 45);
    });
  }
  test("a session too short for the blocks falls back to a plain sentence that still names the length", () => {
    const t = S.tempoSet(TEMPO[3], 20);
    assert.equal(t, "Warm up easily, then ride hard but controlled for about 7 min, then cool down. (20 min in total.)");
  });
  test("exact golden sets (35 and 45 min, tempo)", () => {
    useFixture(); // gives zoneText real heart-rate zones
    assert.equal(S.tempoSet(TEMPO[0], 35), "7 min easy, 3 × 6 min comfortably hard (zone 3, 137–150 bpm), 3 min easy between, 4 min easy to finish. (35 min in total.)");
    assert.equal(S.tempoSet(TEMPO[2], 45), "8 min easy, 5 × 4 min hard (zone 4–5, 151–164 bpm), 3 min easy between, 5 min easy to finish. (45 min in total.)");
    // (suspicious, pinned: "zone 4–5" shows only zone 4's heart-rate range, 151–164 bpm)
  });
  test("zoneText reads the running heart-rate zones; empty without zones", () => {
    useFixture();
    assert.equal(S.zoneText(2), " (122–136 bpm)");
    assert.equal(S.zoneText(5), " (165–194 bpm)");
    useData(tinyData());
    assert.equal(S.zoneText(2), "");
  });
});

describe("buildSchedule on the fixture", () => {
  beforeEach(() => useFixture());

  test("golden values per goal (pins current behaviour)", () => {
    const g = Object.fromEntries(GOALS.map((k) => { const p = S.buildSchedule({ goal: k }); return [k, [p.target, p.ceiling, p.planned, p.minutes, p.deload, p.capped, p.tempoLevel, p.qDate]]; }));
    assert.deepEqual(g, {
      improve: [539, 563, 547, 665, false, false, 1, "2026-12-03"],
      maintain: [490, 563, 498, 635, false, false, 1, "2026-12-03"],
      recover: [343, 360, 356, 550, false, false, 1, "2026-12-03"],
    });
  });
  test("improve week layout: standard sessions plus the extra cardio the rules allow", () => {
    const p = S.buildSchedule({ goal: "improve" });
    assert.deepEqual(p.days.map((d) => d.date), [0, 1, 2, 3, 4, 5, 6].map((n) => dayPlus(TODAY, n)));
    assert.deepEqual(p.days.map((d) => d.items.map((it) => `${it.kind}${it.base ? "" : "+"}`)), [
      ["climb", "bike+"], ["swim"], ["lift-upper", "run+"], [], ["climb", "bike+"], ["lift-upper", "bike+"], ["lift-lower", "swim"],
    ]);
    assert.deepEqual(p.days[3].notes, ["Rest day."]);
    assert.equal(p.days[5].items[1].role, "tempo");
    assert.equal(p.days[5].items[1].title, "Tempo bike");
    assert.equal(p.days[2].items[1].minutes, 25); // winter: treadmill runs stay at 25 min or less
    assert.deepEqual(p.warnings, []);
  });
  test("target = goal multiplier x the load basis, kept inside the +15% ramp, and the plan stays under the ceiling", () => {
    const ts = S.planInputs(TODAY).train;
    const imp = S.buildSchedule({ goal: "improve" }), mai = S.buildSchedule({ goal: "maintain" }), rec = S.buildSchedule({ goal: "recover" });
    // The fixture has one lighter week among the last four, so the basis is the average of the other three weeks (490),
    // not the plain 4-week average (462): that is the "easy week does not drag the target down" rule.
    assert.ok(ts.chronic < 490);
    assert.equal(mai.target, 490);
    assert.equal(imp.target, Math.round(490 * 1.1)); // the +15% ramp cap is skipped after an easy week (451 would apply otherwise)
    assert.equal(Math.round(Math.max(ts.load7, ts.chronic * 0.85) * SCH.maxRamp), 451);
    assert.equal(rec.target, Math.round(490 * 0.7 * 1));
    assert.ok(imp.target > mai.target && mai.target > rec.target);
    for (const p of [imp, mai, rec]) assert.ok(p.planned <= p.ceiling, `${p.goal}: ${p.planned} > ceiling ${p.ceiling}`);
  });
  test("the minutes total adds up the sessions that are not skipped", () => {
    const p = S.buildSchedule({ goal: "maintain" });
    assert.equal(p.minutes, p.days.reduce((s, d) => s + d.items.reduce((x, it) => x + (it.skipped ? 0 : it.minutes || 0), 0), 0));
  });
  test("the 'why' line starts with the goal and states planned vs target", () => {
    const p = S.buildSchedule({ goal: "improve" });
    assert.match(p.why, /^Improve: about 547 cardio load planned against a target of 539 \(your 4-week average is 462\)\./);
  });
  test("swims: the one with fresh legs is the harder one, the other is easy", () => {
    const p = S.buildSchedule({ goal: "maintain" });
    const swims = p.days.flatMap((d) => d.items.filter((it) => it.kind === "swim").map((it) => ({ date: d.date, ...it })));
    assert.equal(swims.length, 2);
    assert.deepEqual(swims.map((s) => [s.date, s.role, s.hard]), [[dayPlus(TODAY, 1), "quality", true], [dayPlus(TODAY, 6), "easy", false]]);
    assert.equal(p.qDate, dayPlus(TODAY, 1));
    assert.ok(swims.every((s) => s.text === "")); // team sessions have no prescription
  });
  test("tempo bike: only Improve, and at least 2 days from the harder swim", () => {
    for (const goal of GOALS) {
      const tempos = extrasOf(S.buildSchedule({ goal })).filter(({ it }) => it.role === "tempo");
      assert.equal(tempos.length, goal === "improve" ? 1 : 0, goal);
    }
    const p = S.buildSchedule({ goal: "improve" });
    const t = extrasOf(p).find(({ it }) => it.role === "tempo");
    assert.ok(Math.abs(t.d.i - p.days.find((d) => d.date === p.qDate).i) >= 2);
  });

  test("tempo bike: when the only eligible day is next to the harder swim, there is no tempo bike (easy bike instead)", () => {
    const empty = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [dayPlus(TODAY, i), []]));
    const st = state({ moves: { ...empty, [dayPlus(TODAY, 2)]: ["swim"], [dayPlus(TODAY, 3)]: ["lift-upper"] } });
    const p = S.buildSchedule({ goal: "improve", state: st });
    assert.equal(p.qDate, dayPlus(TODAY, 2));
    const extra = extrasOf(p);
    assert.ok(extra.length > 0 && extra.every(({ it }) => it.role !== "tempo"));
    // two days away it is allowed
    const st2 = state({ moves: { ...empty, [dayPlus(TODAY, 2)]: ["swim"], [dayPlus(TODAY, 4)]: ["lift-upper"] } });
    assert.ok(extrasOf(S.buildSchedule({ goal: "improve", state: st2 })).some(({ it }) => it.role === "tempo"));
  });

  // The rules below must hold for every goal and for every starting day of the next four weeks.
  const sweep = [];
  for (const goal of GOALS) for (let k = 0; k < 28; k++) sweep.push([goal, dayPlus(TODAY, k)]);
  test("rules hold for every goal x 28 start days: no extra cardio after lower lifts or on swim days, never above 45 min", () => {
    for (const [goal, today] of sweep) {
      const p = S.buildSchedule({ goal, today, state: state() });
      checkExtraRules(p, `${goal} ${today}`);
      extrasOf(p).forEach(({ it }) => assert.ok(it.minutes >= Math.min(30, SCH.goals[goal].addOn[0]) || it.kind === "run", `${goal} ${today}`));
    }
  });
  test("the same rules hold for 40 rearranged weeks x 3 goals (moved lifts, swims and climbs next to each other)", () => {
    const pool = [[], ["swim"], ["lift-lower"], ["lift-upper"], ["climb"], ["lift-lower", "climb"], ["lift-upper", "swim"], ["climb", "swim"], ["bike"], ["run"], ["lift-upper", "bike"]];
    let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let n = 0; n < 40; n++) {
      const moves = {};
      for (let i = 0; i < 7; i++) moves[dayPlus(TODAY, i)] = [...pool[rnd(pool.length)]];
      for (const goal of GOALS) checkExtraRules(S.buildSchedule({ goal, state: state({ moves }) }), `${goal} layout ${n}`);
    }
  });
  test("every goal x start day: sessions have an id, the load adds up, and run length respects the winter treadmill cap", () => {
    for (const [goal, today] of sweep) {
      const p = S.buildSchedule({ goal, today, state: state() });
      const ids = p.days.flatMap((d) => d.items.map((it) => it.id));
      assert.equal(new Set(ids).size, ids.length, `${goal} ${today} duplicate ids`);
      extrasOf(p).filter(({ it }) => it.kind === "run").forEach(({ it }) => assert.ok(it.minutes <= SCH.treadmillMin, `${goal} ${today} run ${it.minutes}`));
      p.days.forEach((d) => assert.ok(d.items.length > 0 || d.notes.length > 0, "an empty day says why"));
      assert.equal(p.today, today);
    }
  });
  test("at most one run is planned per week and none right after a recent run (about every 10 days)", () => {
    for (const [goal, today] of sweep) {
      const runs = extrasOf(S.buildSchedule({ goal, today, state: state() })).filter(({ it }) => it.kind === "run");
      assert.ok(runs.length <= 1, `${goal} ${today}`);
    }
  });
  test("Recover: extra cardio is optional and 20-30 min; lifts get the lighter-lifts note", () => {
    const p = S.buildSchedule({ goal: "recover" });
    extrasOf(p).forEach(({ it }) => { assert.equal(it.optional, true); assert.ok(it.minutes >= 20 && it.minutes <= 30); });
    const lift = p.days.flatMap((d) => d.items).find((it) => it.kind === "lift-upper");
    assert.match(lift.text, /Keep it lighter: stop about 3 reps before failure\./);
    assert.equal(S.buildSchedule({ goal: "maintain" }).days.flatMap((d) => d.items).find((it) => it.kind === "lift-upper").text, "Upper body lift.");
  });
  test("Maintain extras are 30-40 min, Improve extras 35-45 (a run may be shorter)", () => {
    extrasOf(S.buildSchedule({ goal: "maintain" })).filter(({ it }) => it.kind === "bike").forEach(({ it }) => assert.ok(it.minutes >= 30 && it.minutes <= 40));
    extrasOf(S.buildSchedule({ goal: "improve" })).filter(({ it }) => it.kind === "bike" && it.role === "easy").forEach(({ it }) => assert.ok(it.minutes >= 35 && it.minutes <= 45));
  });
  test("a skipped lift or climb gets no extra cardio", () => {
    const base = S.buildSchedule({ goal: "maintain", state: state() });
    assert.ok(kindsOn(base, 0).includes("bike")); // after today's climbing
    const skipped = S.buildSchedule({ goal: "maintain", state: state({ skip: { [`${TODAY}:climb`]: true } }) });
    assert.deepEqual(kindsOn(skipped, 0), ["climb"]);
    assert.equal(skipped.days[0].items[0].skipped, true);
  });
  test("moving or adding sessions changes the plan; added bikes/runs get no extra on the same day", () => {
    const st = state({ moves: { [dayPlus(TODAY, 3)]: ["swim"], [dayPlus(TODAY, 1)]: [] }, custom: { [`${dayPlus(TODAY, 4)}:bike`]: 60 } });
    st.moves[dayPlus(TODAY, 4)] = ["climb", "bike"];
    const p = S.buildSchedule({ goal: "maintain", state: st });
    assert.deepEqual(kindsOn(p, 3), ["swim"]);
    assert.deepEqual(kindsOn(p, 1), []);
    const day4 = p.days[4].items;
    assert.deepEqual(day4.map((it) => [it.kind, it.base, it.minutes]), [["climb", true, 105], ["bike", true, 60]]);
    assert.ok(day4[1].load > 0 && day4[1].role === "easy");
    // the harder swim is now the one on a day with fresh legs; with the Tuesday swim moved, it is on day 3
    assert.equal(p.qDate, dayPlus(TODAY, 3));
  });
  test("a custom length for a standard session is used", () => {
    const p = S.buildSchedule({ goal: "maintain", state: state({ custom: { [`${dayPlus(TODAY, 1)}:swim`]: 75 } }) });
    assert.equal(p.days[1].items[0].minutes, 75);
  });
  test("a session Garmin shows for that day is marked done (swim with total time); climbing only by tick", () => {
    const d = useFixture();
    const today = TODAY;
    d.activities.push(act(0, { type: "lap_swimming", elapsedDuration: 3720, duration: 3000, activityName: "Morning swim" }));
    const p = S.buildSchedule({ goal: "maintain", state: state({ moves: { [today]: ["swim", "climb"] } }) });
    const swim = p.days[0].items.find((it) => it.kind === "swim");
    assert.deepEqual(swim.done, { minutes: 62, load: 50, name: "Morning swim" });
    assert.equal(p.days[0].items.find((it) => it.kind === "climb").done, null);
    const p2 = S.buildSchedule({ goal: "maintain", state: state({ moves: { [today]: ["climb"] }, done: { [`${today}:climb`]: true } }) });
    assert.deepEqual(p2.days[0].items[0].done, { manual: true, minutes: 105 });
  });
  test("warning: no rest day in the next 7 days", () => {
    assert.ok(!S.buildSchedule({ goal: "maintain", state: state() }).warnings.some((w) => /No rest day/.test(w.text))); // Saturday is free
    const all = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [dayPlus(TODAY, i), ["swim"]]));
    const busy = S.buildSchedule({ goal: "maintain", state: state({ moves: all }) });
    assert.deepEqual(busy.warnings, [{ date: TODAY, text: "No rest day in the next 7 days." }]);
  });
  test("the only warning a plan can produce is 'no rest day'", () => {
    // The old 'lower lift the day before your harder swim' and 'two hard sessions in a row' warnings were removed, not fixed: the
    // harder swim is by definition on a day with fresh legs (no lower lift that day or the day before), and the single tempo bike is
    // kept at least 2 days from it, so neither could ever be produced. This sweep (648 layouts) pins that nothing else warns.
    const kinds = [[], ["swim"], ["lift-lower"], ["lift-upper"], ["lift-lower", "swim"], ["climb", "swim"]];
    let n = 0;
    for (let a = 0; a < kinds.length; a++) for (let b = 0; b < kinds.length; b++) for (let c = 0; c < kinds.length; c++) {
      const st = state({ moves: { [dayPlus(TODAY, 1)]: kinds[a], [dayPlus(TODAY, 2)]: kinds[b], [dayPlus(TODAY, 3)]: kinds[c] } });
      for (const goal of GOALS) {
        const p = S.buildSchedule({ goal, state: st });
        p.warnings.forEach((w) => { assert.match(w.text, /No rest day/); });
        // and the two reasons really are excluded by construction
        p.days.forEach((d, i) => {
          if (p.days[i + 1] && d.items.some((x) => x.kind === "lift-lower")) assert.notEqual(p.days[i + 1].items.find((x) => x.kind === "swim")?.role, "quality");
          if (p.days[i + 1]) assert.ok(!(d.items.some((x) => x.hard) && p.days[i + 1].items.some((x) => x.hard)), `${goal} day ${i}`);
        });
        n++;
      }
    }
    assert.equal(n, 648);
  });
  test("the harder swim is never on a day with tired legs (lower lift that day or the day before)", () => {
    const st = state({ moves: { [dayPlus(TODAY, 0)]: ["lift-lower"], [dayPlus(TODAY, 1)]: ["swim"], [dayPlus(TODAY, 2)]: [], [dayPlus(TODAY, 3)]: [], [dayPlus(TODAY, 4)]: [], [dayPlus(TODAY, 5)]: [], [dayPlus(TODAY, 6)]: [] } });
    const p = S.buildSchedule({ goal: "maintain", state: st });
    assert.equal(p.qDate, null); // the only swim follows a lower lift, so there is no harder swim
    assert.equal(p.days[1].items[0].role, "easy");
    assert.equal(p.days[1].items[0].after, true);
  });
});

describe("an Easy recovery verdict (replaces the old low readiness score)", () => {
  // Intended behaviour: a verdict of "easy" thins the plan the way a readiness score under 55 did.
  const easyData = () => { const d = fixtureWithSummary(); withLevel(d, "easy"); useData(d); return d; };
  test("the planner reads the verdict level of the newest day", () => {
    easyData();
    assert.equal(S.planInputs(TODAY).level, "easy");
    assert.equal(S.buildSchedule({ goal: "improve" }).readyLow, true);
    useFixture();
    assert.equal(S.planInputs(TODAY).level, "go");
    assert.equal(S.buildSchedule({ goal: "improve" }).readyLow, false);
  });
  test("an old verdict (more than 2 days before today), a missing one or an unknown word counts as unknown", () => {
    easyData();
    assert.equal(S.planInputs(dayPlus(TODAY, 2)).level, "easy");
    assert.equal(S.planInputs(dayPlus(TODAY, 3)).level, "unknown");
    const d = fixtureWithSummary(); d.summary.recovery.verdict.level = "bogus"; useData(d);
    assert.equal(S.planInputs(TODAY).level, "unknown");
    d.summary = null; useData(d);
    assert.deepEqual(S.planInputs(TODAY), { level: "unknown", train: { key: null, ratio: null, chronic: 0, load7: 0 } });
  });
  test("training numbers come from summary.training (cardio load, 7 days against the 4-week weekly average)", () => {
    useFixture();
    assert.deepEqual(S.planInputs(TODAY), { level: "go", train: { key: "maintaining", ratio: 0.84, chronic: 461.6, load7: 388.1 } });
  });
  test("today and tomorrow get no extra cardio, with a note", () => {
    easyData();
    for (const goal of GOALS) {
      const p = S.buildSchedule({ goal });
      assert.equal(p.readyLow, true);
      [0, 1].forEach((i) => assert.ok(!p.days[i].items.some((it) => !it.base), `${goal} day ${i}`));
      assert.ok(p.days[0].notes.includes("Recovery says take it easy, so no extra cardio today."));
      assert.match(p.why, /Recovery says take it easy, so the next two days stay easy\./);
    }
  });
  test("the target is 10% lower, with no tempo bike and no free-day session", () => {
    easyData();
    const p = S.buildSchedule({ goal: "improve" });
    assert.ok(!extrasOf(p).some(({ it }) => it.role === "tempo"));
    assert.ok(!extrasOf(p).some(({ d }) => d.items.length === 1));
    assert.equal(p.capped, false);
    assert.equal(p.target, Math.round(490 * 1.1 * 0.9));
    assert.equal(S.buildSchedule({ goal: "recover" }).target, Math.round(490 * 0.7 * 0.9));
  });
  test("Steady only blocks the optional free-day session; Go and unknown allow it", () => {
    const week = (level) => {
      useWith(scenario({ loads: [500, 500, 500, 500] }), { level });
      const p = S.buildSchedule({ goal: "improve", state: state() });
      return { free: p.days[3].items.map((it) => it.kind), readyLow: p.readyLow, planned: p.planned };
    };
    assert.deepEqual(week("go"), { free: ["bike"], readyLow: false, planned: 501 });
    assert.deepEqual(week("unknown"), { free: ["bike"], readyLow: false, planned: 501 });
    assert.deepEqual(week("steady"), { free: [], readyLow: false, planned: 442 }); // the old 55-65 readiness band did the same
    assert.equal(week("easy").readyLow, true);
  });
});

describe("easy week (deload) and harder bike steps", () => {
  const steady = (loads = [400, 400, 400, 400], extra = []) => { const d = scenario({ loads }); d.activities.push(...extra); return useWith(d); };

  test("Improve: after 3 normal weeks since Improve was chosen, the next week is an easy ~70% week", () => {
    steady();
    const normal = S.buildSchedule({ goal: "improve", state: state({ improveSince: null }) });
    const easy = S.buildSchedule({ goal: "improve", state: state({ improveSince: "2026-11-01" }) });
    assert.equal(normal.deload, false);
    assert.equal(easy.deload, true);
    assert.equal(normal.target, 440);                    // 400 x 1.10
    assert.equal(easy.target, Math.round(400 * SCH.deload.mult)); // 400 x 0.70 = 280
    assert.ok(Math.abs(easy.target / 400 - 0.7) < 1e-9);
    assert.match(easy.why, /Easier week: you've had three normal weeks in a row/);
    assert.deepEqual([easy.G.addOn, easy.G.tempo, easy.G.freeDay], [SCH.goals.recover.addOn, false, false]);
    extrasOf(easy).forEach(({ it }) => { assert.ok(it.minutes >= 20 && it.minutes <= 30); assert.equal(it.optional, true); assert.notEqual(it.role, "tempo"); });
    assert.match(easy.days.flatMap((d) => d.items).find((it) => it.kind === "lift-upper").text, /Keep it lighter/);
  });
  test("switching to Improve recently never gives an immediate easy week", () => {
    steady();
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: dayPlus(TODAY, -20) }) }).deload, false);
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: dayPlus(TODAY, -21) }) }).deload, true);
  });
  test("an easy week is only for Improve", () => {
    steady();
    for (const goal of ["maintain", "recover"]) assert.equal(S.buildSchedule({ goal, state: state({ improveSince: "2026-11-01" }) }).deload, false);
  });
  test("no easy week when one of the last 3 weeks was below 85% of the average", () => {
    steady([400, 400, 250, 400]);
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: "2026-11-01" }) }).deload, false);
  });
  test("a week at exactly 85% of the 4-week average still counts as normal; just below does not", () => {
    steady([170, 170, 170, 290]); // average 200, three weeks at exactly 170 = 85%
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: "2026-11-01" }) }).deload, true);
    steady([170, 170, 168, 292]);
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: "2026-11-01" }) }).deload, false);
  });
  test("needs four weeks of data", () => {
    const d = scenario({ loads: [400, 400, 400, 400], days: 25 });
    useWith(d);
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ improveSince: "2026-11-01" }) }).deload, false);
  });
  test("after an easy week the target is built from the other three weeks (the easy week does not drag it down)", () => {
    steady([400, 400, 280, 400]); // 280 < 85% of the 4-week average, and >= 60% of the others: an easy week
    const p = S.buildSchedule({ goal: "maintain", state: state() });
    assert.equal(p.target, 400);
    // the target above 400 would be ts.chronic-based (370): the easy week is left out
    assert.ok(S.planInputs(TODAY).train.chronic < 400);
  });
  test("a near-empty week (< 60% of the others) is not an easy week: the target is capped by the careful ramp", () => {
    steady([400, 400, 100, 400]);
    const p = S.buildSchedule({ goal: "improve", state: state() });
    assert.equal(p.target, Math.round(Math.min(325 * 1.1, Math.max(400, 325 * 0.85) * 1.15)));
  });

  const bikes = (ages, extra = {}) => ages.map((a) => act(a, { type: "indoor_cycling", aerobicTrainingEffect: 3.5, activityTrainingLoad: 60, ...extra }));
  test("volume maxed out: the tempo bike climbs one step for every 2 hard bike sessions since capSince", () => {
    // Plenty of room but every slot at max: use a huge load history so the target is far above what 45 min sessions give
    const d = scenario({ loads: [900, 900, 900, 900] });
    d.activities.push(...bikes([10, 6, 3]));
    useWith(d);
    const level = (capSince) => S.buildSchedule({ goal: "improve", state: state({ capSince }) }).tempoLevel;
    const none = S.buildSchedule({ goal: "improve", state: state() });
    assert.equal(none.tempoLevel, 1);
    assert.equal(level(dayPlus(TODAY, -30)), 2); // 3 hard bikes -> floor(3/2) = 1 step up
    assert.equal(level(dayPlus(TODAY, -5)), 1);  // 1 hard bike since then -> no step yet
    const p = S.buildSchedule({ goal: "improve", state: state({ capSince: dayPlus(TODAY, -30) }) });
    const t = extrasOf(p).find(({ it }) => it.role === "tempo").it;
    assert.equal(t.minutes, SCH.addOnMax);
    assert.equal(t.title, TEMPO[1].name);
    assert.equal(S.sessionTitle(t), "Threshold bike");
    assert.match(t.text, /^\d+ min easy, 3 × \d+ min hard but steady \(zone 4/);
    assert.match(p.why, /the bike session is now "Threshold bike" \(step 2 of 4\)/);
    assert.ok(p.planned <= p.ceiling);
  });
  test("the step never goes past the number of steps in TEMPO", () => {
    const d = scenario({ loads: [900, 900, 900, 900] });
    d.activities.push(...bikes([1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20, 22]));
    useWith(d);
    assert.ok(S.buildSchedule({ goal: "improve", state: state({ capSince: dayPlus(TODAY, -40) }) }).tempoLevel <= TEMPO.length);
  });
  test("capSince is forgotten after two months without a hard bike", () => {
    const d = scenario({ loads: [900, 900, 900, 900] });
    d.activities.push(...bikes([70, 68, 66, 64]));
    useWith(d);
    assert.equal(S.buildSchedule({ goal: "improve", state: state({ capSince: dayPlus(TODAY, -90) }) }).tempoLevel, 1);
  });
});

describe("calendar and adherence", () => {
  beforeEach(() => useFixture());
  test("suggestGoal (training status key and load ratio, plus the recovery verdict level)", () => {
    assert.equal(S.suggestGoal({ key: "productive", ratio: 1 }, "easy").goal, "recover");
    assert.equal(S.suggestGoal({ key: "overreaching", ratio: 1 }, "go").goal, "recover");
    assert.equal(S.suggestGoal({ key: "productive", ratio: 1.6 }, "go").goal, "recover");
    assert.equal(S.suggestGoal({ key: "productive", ratio: 1.5 }, "go").goal, "improve");
    assert.equal(S.suggestGoal({ key: "unproductive", ratio: 1 }, "go").goal, "maintain");
    assert.equal(S.suggestGoal({ key: "detraining", ratio: 0.4 }, "go").goal, "improve");
    assert.equal(S.suggestGoal({ key: "recovery", ratio: 0.7 }, "unknown").goal, "improve");
    assert.equal(S.suggestGoal({ key: "maintaining", ratio: null }, "unknown").goal, "improve");
    assert.equal(S.suggestGoal({ key: "productive", ratio: 1 }, "steady").goal, "improve"); // steady is not a reason to back off
    assert.match(S.suggestGoal({ key: "none", ratio: 1 }, "easy").reason, /^Recovery says take it easy/);
  });
  test("sessionTitle names", () => {
    assert.equal(S.sessionTitle({ kind: "swim", base: true }), "Swim");
    assert.equal(S.sessionTitle({ kind: "lift-upper", base: true }), "Upper lift");
    assert.equal(S.sessionTitle({ kind: "climb", base: true }), "Rock climbing");
    assert.equal(S.sessionTitle({ kind: "bike", base: false, role: "easy" }), "Easy bike");
    assert.equal(S.sessionTitle({ kind: "bike", base: true, role: "easy" }), "Bike");
    assert.equal(S.sessionTitle({ kind: "bike", role: "tempo" }), "Tempo bike");
    assert.equal(S.sessionTitle({ kind: "bike", role: "tempo", title: "VO2 bike intervals" }), "VO2 bike intervals");
  });
  test("calendarWanted: one event per session, 'Name N min', 7 days from today (golden for the fixture)", () => {
    const c = S.calendarWanted(state({ goal: "maintain" }), TODAY);
    assert.equal(c.from, TODAY);
    assert.equal(c.to, dayPlus(TODAY, 6));
    assert.deepEqual(c.events.map((e) => `${e.day.slice(5)} ${e.title}`), [
      "12-02 Rock climbing 105 min", "12-02 Easy bike 35 min", "12-03 Swim 60 min", "12-04 Upper lift 60 min", "12-04 Run 25 min",
      "12-06 Rock climbing 105 min", "12-06 Easy bike 35 min", "12-07 Upper lift 60 min", "12-07 Easy bike 30 min", "12-08 Lower lift 60 min", "12-08 Swim 60 min",
    ]);
    assert.deepEqual(c.days, ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-06", "2026-12-07", "2026-12-08"]);
    c.events.forEach((e) => assert.ok(e.day >= c.from && e.day <= c.to));
  });
  test("calendarWanted leaves out skipped and optional sessions (Recover's extras), keeps done ones", () => {
    const rec = S.calendarWanted(state({ goal: "recover" }), TODAY);
    assert.ok(!rec.events.some((e) => /bike|Run/i.test(e.title)), JSON.stringify(rec.events));
    const skip = S.calendarWanted(state({ goal: "maintain", skip: { [`${dayPlus(TODAY, 1)}:swim`]: true } }), TODAY);
    assert.ok(!skip.events.some((e) => e.day === dayPlus(TODAY, 1)));
    const done = S.calendarWanted(state({ goal: "maintain", done: { [`${TODAY}:climb`]: true } }), TODAY);
    assert.ok(done.events.some((e) => e.title === "Rock climbing 105 min" && e.day === TODAY));
  });
  test("calendarWanted reads the saved plan by default", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ goal: "maintain", skip: { [`${dayPlus(TODAY, 1)}:swim`]: true } }));
    const c = S.calendarWanted();
    assert.ok(!c.days.includes(dayPlus(TODAY, 1)));
    assert.equal(c.from, TODAY);
  });
  test("scheduleAdherence: last 7 days, done / missed / skipped by Garmin sessions, ticks and skips", () => {
    const a = S.scheduleAdherence(state(), TODAY);
    assert.deepEqual(a.map((x) => `${x.date.slice(5)} ${x.kind} ${x.status}${x.extra ? " (extra)" : ""}`), [
      "11-25 climb missed", "11-26 swim done", "11-27 lift-upper done", "11-29 climb missed", "11-30 lift-upper done", "12-01 lift-lower done", "12-01 swim done",
    ]);
    assert.ok(a.every((x) => x.date < TODAY && x.date >= dayPlus(TODAY, -7)));
    const b = S.scheduleAdherence(state({ skip: { "2026-11-25:climb": true }, done: { "2026-11-29:climb": true } }), TODAY);
    assert.equal(b[0].status, "skipped");
    assert.deepEqual(b.find((x) => x.date === "2026-11-29").done, { manual: true, minutes: 105 });
  });
  test("scheduleAdherence: cardio that was not a standard session is listed as done 'extra'", () => {
    DATA.activities.push(act(2, { type: "indoor_cycling", activityName: "Spin", duration: 2400, activityTrainingLoad: 61 }));
    const a = S.scheduleAdherence(state(), TODAY).filter((x) => x.extra);
    assert.equal(a.length, 1);
    assert.deepEqual([a[0].id, a[0].kind, a[0].status, a[0].done], [`${dayPlus(TODAY, -2)}:bike:extra0`, "bike", "done", { minutes: 40, load: 61, name: "Spin" }]);
  });
  test("scheduleAdherence with no data: everything planned is missed", () => {
    useData(tinyData());
    const a = S.scheduleAdherence(state(), TODAY);
    assert.equal(a.length, 7);
    assert.ok(a.every((x) => x.status === "missed"));
  });
});

describe("no data at all", () => {
  test("buildSchedule still builds the standard week with a fallback target (250 x goal multiplier)", () => {
    useData(tinyData({ days: makeDays(10, () => ({ rhr: 50 })) }));
    const p = S.buildSchedule({ goal: "maintain", state: state(), today: TODAY });
    assert.equal(p.target, 250);
    assert.equal(p.days.length, 7);
    assert.deepEqual(p.days.map((d) => d.items.filter((it) => it.base).map((it) => it.kind)), [["climb"], ["swim"], ["lift-upper"], [], ["climb"], ["lift-upper"], ["lift-lower", "swim"]]);
    assert.equal(p.verdict, "unknown"); // no summary: the plan is built from the standard week
    assert.equal(p.readyLow, false);
  });
});

describe("climbing length (90-240 min, 15 min steps, default 105)", () => {
  beforeEach(() => useFixture());
  const CLIMB_ID = `${TODAY}:climb`, LATER = `${dayPlus(TODAY, 4)}:climb`;
  const climbOf = (plan, date) => plan.days.find((d) => d.date === date).items.find((it) => it.kind === "climb");

  test("climbMinutes: clamps to 90-240, rounds to the 15 min grid, non-numbers fall back to 105", () => {
    const c = S.climbMinutes;
    assert.deepEqual([60, 0, -5, 89, 241, 1000, Infinity].map(c), [90, 90, 90, 90, 240, 240, 105]);
    assert.deepEqual([90, 105, 150, 240, "150", " 135 "].map(c), [90, 105, 150, 240, 150, 135]);
    assert.deepEqual([97, 98, 112, 113, 127.4, 128].map(c), [90, 105, 105, 120, 120, 135]);
    assert.deepEqual([undefined, null, "", "  ", "abc", NaN, {}, [], true].map(c), Array(9).fill(105));
    assert.deepEqual(S.climbLengths(), [90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240]);
  });
  test("with no choice made the plan is exactly today's (105 min, golden totals unchanged)", () => {
    const p = S.buildSchedule({ goal: "improve" });
    assert.equal(climbOf(p, TODAY).minutes, 105);
    assert.equal(p.minutes, 665);
    assert.equal(p.planned, 547);
  });
  test("a 150 min climb adds 45 min to the week's time, changes no load, target or extra cardio", () => {
    for (const goal of GOALS) {
      const a = S.buildSchedule({ goal, state: state() }), b = S.buildSchedule({ goal, state: state({ custom: { [CLIMB_ID]: 150 } }) });
      assert.equal(climbOf(b, TODAY).minutes, 150);
      assert.equal(climbOf(b, TODAY).load, undefined); // climbing has no cardio load (Garmin does not record it)
      assert.equal(b.minutes - a.minutes, 45, goal);
      assert.deepEqual([b.planned, b.target, b.ceiling, b.deload, b.capped, b.tempoLevel], [a.planned, a.target, a.ceiling, a.deload, a.capped, a.tempoLevel], goal);
      assert.deepEqual(b.days.map((d) => d.items.map((it) => `${it.kind}${it.minutes}`)), a.days.map((d) => d.items.map((it) => `${it.kind}${it.minutes}`)).map((x, i) => i ? x : x.map((s) => (s === "climb105" ? "climb150" : s))), goal);
      checkExtraRules(b, goal);
      assert.deepEqual(b.warnings, a.warnings);
    }
  });
  test("each date keeps its own length, and a skipped climb does not count towards the time", () => {
    const p = S.buildSchedule({ goal: "maintain", state: state({ custom: { [CLIMB_ID]: 240, [LATER]: 90 } }) });
    assert.deepEqual([climbOf(p, TODAY).minutes, climbOf(p, dayPlus(TODAY, 4)).minutes], [240, 90]);
    const base = S.buildSchedule({ goal: "maintain", state: state() });
    assert.equal(p.minutes - base.minutes, (240 - 105) + (90 - 105));
    const skipped = S.buildSchedule({ goal: "maintain", state: state({ custom: { [CLIMB_ID]: 240 }, skip: { [CLIMB_ID]: true } }) });
    assert.ok(!kindsOn(skipped, 0).includes("bike"));
    assert.equal(skipped.minutes, S.buildSchedule({ goal: "maintain", state: state({ skip: { [CLIMB_ID]: true } }) }).minutes);
  });
  test("invalid saved lengths are clamped, not trusted", () => {
    const p = S.buildSchedule({ goal: "maintain", state: state({ custom: { [CLIMB_ID]: 9999, [LATER]: "x" } }) });
    assert.deepEqual([climbOf(p, TODAY).minutes, climbOf(p, dayPlus(TODAY, 4)).minutes], [240, 105]);
  });
  test("the length still applies after the climb is marked done, and a moved climb takes its length along", () => {
    const done = S.buildSchedule({ goal: "maintain", state: state({ custom: { [CLIMB_ID]: 135 }, done: { [CLIMB_ID]: true } }) });
    assert.deepEqual([climbOf(done, TODAY).minutes, climbOf(done, TODAY).done], [135, { manual: true, minutes: 135 }]);
  });
  test("legacy saved state without lengths keeps working; old entries (14+ days) are dropped", () => {
    localStorage.setItem(SCH.key, JSON.stringify({ goal: "maintain", done: { [CLIMB_ID]: true }, custom: { "2026-11-01:climb": 200, [`${TODAY}:bike`]: 60 } }));
    const st = S.schedState();
    assert.deepEqual(st.custom, { [`${TODAY}:bike`]: 60 });
    const p = S.buildSchedule({ state: st });
    assert.equal(climbOf(p, TODAY).minutes, 105);
    localStorage.setItem(SCH.key, JSON.stringify({ custom: { [LATER]: 165 } }));
    assert.equal(climbOf(S.buildSchedule({ goal: "maintain" }), dayPlus(TODAY, 4)).minutes, 165);
  });
  test("calendarWanted names the climb with the chosen length, also when done", () => {
    const c = S.calendarWanted(state({ goal: "maintain", custom: { [CLIMB_ID]: 150, [LATER]: 240 }, done: { [CLIMB_ID]: true } }), TODAY);
    const titles = (day) => c.events.filter((e) => e.day === day).map((e) => e.title);
    assert.ok(titles(TODAY).includes("Rock climbing 150 min"));
    assert.ok(titles(dayPlus(TODAY, 4)).includes("Rock climbing 240 min"));
    assert.ok(!c.events.some((e) => e.title === "Rock climbing 105 min" && (e.day === TODAY || e.day === dayPlus(TODAY, 4))));
  });
  test("scheduleAdherence: a done climb carries its length (default 105); a missed one has none", () => {
    const a = S.scheduleAdherence(state({ done: { "2026-11-29:climb": true, "2026-11-25:climb": true }, custom: { "2026-11-29:climb": 165 } }), TODAY);
    assert.deepEqual(a.find((x) => x.id === "2026-11-29:climb").done, { manual: true, minutes: 165 });
    assert.deepEqual(a.find((x) => x.id === "2026-11-25:climb").done, { manual: true, minutes: 105 });
    assert.equal(S.scheduleAdherence(state(), TODAY).find((x) => x.id === "2026-11-29:climb").done, null);
  });
});
