// Tuning constants. Everything meant to be adjusted by hand lives here: the thresholds and weights behind
// training status (TS), VO2 max (VO), readiness (RD), gym status (GS, HV), the weekly plan (SCH, TEMPO) and the
// refresh timings. Tune them by comparing the dashboard with the watch (see CLAUDE.md).
// This file only holds plain data: no DOM, no storage, nothing runs at import time.

export const PASS_KEY = "garmin-dashboard-pass";

export const SYNC_STALE_MIN = 60;   // Garmin's newest watch data older than this (at fetch time) = the watch hasn't synced
export const FRESH_FETCH_MIN = 10;  // data fetched this recently counts as "already up to date"

/* ---------- Estimated training status ----------
   Garmin's API doesn't provide Training Status (it needs VO2 max), so this estimates it from
   training load (Garmin's own per-workout number) and a fitness trend led by swimming.
   All thresholds are in TS so they are easy to tune. See CLAUDE.md for the full explanation. */

export const TS = {
  minDays: 28, minWorkouts: 6,             // below this: "No status"
  over: 1.5, overStressed: 1.3,            // load ratio (this week / 4-week weekly average)
  recovery: 0.8, detrain: 0.5, peakMax: 1.05, productiveMin: 1.0,
  swimMinDist: 1500, swimMinN: 4, swimTol: 0.03,   // swim windows: last 28 days vs the 28 before
  rhrTol: 1.5, rhrRise: 3, hrvTol: 0.05,
  trendCut: 0.25,                          // weighted vote needed to call a trend
  anaerobicMinTE: 2.0,                     // anaerobic training effect that counts as high-intensity work
  anaerobicWeight: 0.5,                    // anaerobic scores read high, so they count half in the load split
};

/* ---------- VO2 max ----------
   Garmin's API has no VO2 max, so it is worked out the way Garmin does it from running: speed (grade
   adjusted) against heart rate. Swimming can't give a true VO2 max (swim oxygen cost depends on technique),
   so "Swim VO2 max" is a trend index: swim speed per fraction of heart-rate reserve, scaled to the running
   number. Read it as up / down / flat. Swims are only ever compared within the same pool length. */

export const VO = {
  runMinSec: 600, runMinDist: 1000, runMinSpeed: 1.5, hrrLo: 0.55, hrrHi: 0.95,
  longRunMin: 40,             // longer runs drift in heart rate; they only count when there are too few others
  runOffset: -2.0,            // fitted to the watch's value (56-57)
  swimMinDist: 1500, swimHrMax: 181, swimHrrLo: 0.45, swimHrrHi: 0.95,
  swimTechSwolf: 1.08,        // swims with SWOLF this far above your usual in that pool look like drill/technique sessions and are left out
  smoothRun: 3, smoothSwim: 5, // sessions in the chart's rolling median
  swimScale: 34.3,            // makes a typical recent swim read about the same as the running value
  currentDays: 42, minN: 2, tol: 0.02,
};

export const RD = {
  weights: { hrv: 0.30, sleep: 0.25, rhr: 0.15, load: 0.30 },
  minParts: 3,
  baselineDays: 42, nights: 3,
  halfLifeDays: 1.4,         // how fast a workout's fatigue fades
  steadyLoad: 2.54,          // decayed load of steady daily training, in days of average load
  labels: [[85, "Prime", "good"], [70, "Good", "good"], [55, "Moderate", "warning"], [40, "Low", "serious"], [0, "Poor", "critical"]],
};

export const HV = {
  loadPerSet: 4,                 // gym load per hard set (a 20-set session ~ 80, a hard swim ~ 150)
  hardTypes: ["normal", "failure", "dropset"],
  e1rmMaxReps: 12,               // 1-rep-max estimates are only trusted up to this many reps
  matchSlackMin: 45,             // Hevy and Garmin sessions match if they overlap within this many minutes
  trendTol: 0.02,                // a lift counts as up/down when its best estimated 1RM moves by 2%
  minLifts: 3, minSessions: 2,   // lifts needed for a trend; sessions per 4-week window per lift
  volumeTol: 0.10,
  freshHeavySets: 4,             // sets in a muscle group that make it "worked hard"
  freshDays: 2,                  // days until a worked muscle group counts as fresh again
  pairMinN: 8,                   // sessions per group before the strength-vs-swim comparison is shown
};
// Gym status thresholds (same shape as TS). `over` is higher than for cardio: weekly lifting load is lumpier (3 sessions one week, 2 the next).
export const GS = {
  minDays: 28, minSessions: 6, over: 2.0, overStressed: 1.3, recovery: 0.8, detrain: 0.5, peakMax: 1.05, productiveMin: 1.0, trendCut: 0.25,
};
export const MUSCLE_GROUP = { chest: "push", shoulders: "push", triceps: "push", lats: "pull", upper_back: "pull", traps: "pull", biceps: "pull", forearms: "pull",
  quadriceps: "legs", hamstrings: "legs", glutes: "legs", calves: "legs", abductors: "legs", adductors: "legs", abdominals: "core", lower_back: "core" };
export const GROUPS = [["push", "Push", "--s1"], ["pull", "Pull", "--s3"], ["legs", "Legs", "--s2"], ["core", "Core", "--s4"]];

// Rough healthy shares of 28-day load. A guide only, not Garmin's targets.
export const FOCUS_TARGETS = [
  { key: "low", label: "Low aerobic", lo: 0.4, hi: 0.7, colorVar: "--s3" },
  { key: "high", label: "High aerobic", lo: 0.25, hi: 0.5, colorVar: "--s1" },
  { key: "an", label: "Anaerobic", lo: 0.05, hi: 0.2, colorVar: "--s2" },
];

/* ---------- Schedule ----------
   A 7-day plan: your fixed weekly skeleton plus aerobic sessions where they make sense. The goal (improve /
   maintain / recover) sets how hard the week is. Moves, ticks and the goal are kept on this device only. */

export const SCH = {
  key: "garmin-schedule-v1",
  // Your fixed week (0 = Sunday). Edit here to change the standard week.
  skeleton: { 1: ["lift-upper"], 2: ["lift-lower", "swim"], 3: ["climb"], 4: ["swim"], 5: ["lift-upper"], 6: [], 0: ["climb"] },
  addOnMax: 45,                  // no extra cardio session is ever longer than this (minutes)
  maxRamp: 1.15,                 // never plan more than +15% over last week's load
  // Recovery verdict levels from the data layer (summary.recovery.verdict.level, docs/DATA.md). "easy" takes the place of the old
  // readiness score under 55: no extra cardio for two days, no tempo bike, no free-day session, a 10% lower target.
  // "steady" (the old 55-65 band) only blocks the optional free-day session. An older verdict than verdictMaxAgeDays is ignored.
  levels: ["go", "steady", "easy", "unknown"],
  lowLevels: ["easy"], freeDayLevels: ["go", "unknown"], verdictMaxAgeDays: 2,
  winter: [10, 11, 0, 1, 2, 3],  // Nov-Apr: running is on a treadmill, so it is kept low
  deload: { after: 3, minShare: 0.85, mult: 0.7 }, // Improve: after 3 normal weeks in a row, the next one is easy (about 70% of target)
  tempoLoad: [1, 1.1, 1.2, 1.3], // harder bike sessions load more per minute
  hardBikeEvery: 2,              // completed hard bike sessions needed for each step up in bike intensity
  runEveryDays: 10, treadmillMin: 25, outdoorRunMin: 35,
  goals: {
    improve:  { label: "Improve",  mult: 1.10, addOn: [35, 45], tempo: true,  freeDay: true,  lift: "" },
    maintain: { label: "Maintain", mult: 1.00, addOn: [30, 40], tempo: false, freeDay: false, lift: "" },
    recover:  { label: "Recover",  mult: 0.70, addOn: [20, 30], tempo: false, freeDay: false, lift: "Keep it lighter: stop about 3 reps before failure." },
  },
  // How long each session takes (minutes). Swims are your team sessions; bike and run are chosen when you add them.
  // Climbing length is chosen per session on the Schedule page (90-240 min in 15 min steps); 105 is the default.
  climbRange: { min: 90, max: 240, step: 15 },
  minutes: { "lift-upper": 60, "lift-lower": 60, climb: 105, swim: 60, bike: 45, run: 30 },
  text: {
    improve: "Build fitness: a little more cardio than usual, with extra aerobic work after lifting and climbing and one tempo bike.",
    maintain: "Hold your level: your usual load, with easy extra cardio after lifting and climbing and no extra hard work.",
    recover: "Ease off: about 70% of your usual load, with short optional easy cardio and lighter lifts.",
  },
  kinds: {
    "lift-upper": { label: "Upper lift", color: "--act-strength" },
    "lift-lower": { label: "Lower lift", color: "--act-strength" },
    swim: { label: "Swim", color: "--act-swim" },
    climb: { label: "Rock climbing", color: "--act-climb" },
    bike: { label: "Bike", color: "--act-bike" },
    run: { label: "Run", color: "--act-run" },
  },
};

// The weekly bike session. It stays a tempo session while the week's volume can still grow; once volume is maxed out
// (45 min caps) it gets harder step by step instead, one step for every two hard bike sessions you complete.
// A set is built to fit the session length exactly: warm-up + hard blocks + easy gaps + cool-down = the minutes shown.
// Each step has a fixed number of blocks and gap length; the block length is whatever fits (whole minutes), and any
// minutes left over go to a longer warm-up and cool-down.
export const TEMPO = [
  { name: "Tempo bike", reps: 3, gap: 3, warm: 6, cool: 4, hard: "comfortably hard", zone: 3 },
  { name: "Threshold bike", reps: 3, gap: 2, warm: 6, cool: 4, hard: "hard but steady", zone: 4 },
  { name: "Bike intervals", reps: 5, gap: 3, warm: 8, cool: 5, hard: "hard", zone: 4, zoneEnd: 5 },
  { name: "VO2 bike intervals", reps: 6, gap: 2, warm: 8, cool: 5, hard: "very hard", zone: 5 },
];
