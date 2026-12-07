"""Tuning constants for the calculations in the summary block.

These are the same numbers the browser used (the removed site/js/config.js: TS, VO, RD, HV, GS) so the Python results match the old
dashboard. Change a number here, run the tests, and the next fetch uses it. Plain data only: no code runs on import.
"""
from __future__ import annotations

# Aerobic (cardio) training status.
TS = dict(
    minDays=28, minWorkouts=6,
    over=1.5, overStressed=1.3, recovery=0.8, detrain=0.5, peakMax=1.05, productiveMin=1.0,
    swimMinDist=1500, swimMinN=4, swimTol=0.03,
    rhrTol=1.5, rhrRise=3, hrvTol=0.05,
    trendCut=0.25,
    anaerobicMinTE=2.0, anaerobicWeight=0.5,
)

# VO2 max estimates (running), the swim index and running efficiency.
VO = dict(
    runMinSec=600, runMinDist=1000, runMinSpeed=1.5, hrrLo=0.55, hrrHi=0.95,
    longRunMin=40, runOffset=-2.0,
    swimMinDist=1500, swimHrMax=181, swimHrrLo=0.45, swimHrrHi=0.95, swimTechSwolf=1.08,
    smoothRun=3, smoothSwim=5, swimScale=34.3,
    currentDays=42, minN=2, tol=0.02,
)

# Recovery facts (what used to be the readiness score's inputs).
RD = dict(
    nights=3,                 # nights averaged for HRV and sleep score
    hrvBaselineDays=42,       # earlier days used for the personal HRV range
    rhrBaselineDays=30,       # earlier days used for the resting heart rate baseline
    minBaselineValues=14,     # a baseline needs at least this many readings
    minSdValues=4,            # a spread (SD) needs at least this many readings
    hrvMinSdShare=0.05,       # the HRV band is never narrower than +/- 5 % of the mean
    rhrMinSd=1.0,             # the resting HR band is never narrower than +/- 1 bpm
    halfLifeDays=1.4,         # how fast a workout's fatigue fades
    steadyLoad=2.54,          # decayed load of steady daily training, in days of average load
    loadLight=0.7, loadHeavy=1.2,   # load ratio below / above these = light / heavy
    sleepScoreLow=60, sleepScoreHigh=90,   # Garmin: below 60 poor, 90 and up excellent
    sleepNeedLow=0.85, sleepNeedHigh=1.15,  # slept time as a share of the need
    minDays=14,               # rows of history before the load ratio is shown
    garminBandMaxAgeDays=7,   # use Garmin's HRV band from the last 7 days at most
)

# Readiness score (0-100): four facts, up to 25 points each, then clamped into the verdict's band.
RS = dict(
    pointsPerFact=25,
    bands=dict(easy=(0, 39), steady=(40, 69), go=(70, 100)),
)

# Sleep consistency (bedtime and wake time spread, in minutes).
SC = dict(
    minNights=7,              # a window needs this many nights with times, else it has no numbers
    windows=(14, 30),         # nights looked at
    steadyBelow=30,           # bedtime spread (SD) under 30 min = steady
    mixedUpTo=60,             # 30 to 60 = mixed, over 60 = irregular
    afterMidnightBefore=720,  # a bedtime before 12:00 counts as after midnight (+24 h)
)

# Chart marks (ticks on the HRV and resting heart rate charts). Keep them rare: about 1 day in 6 or fewer.
CM = dict(
    days=90,                  # day rows that can carry a mark (the longest chart range)
    hardTimes=2.0,            # a day's training load at least this many times your usual daily load = "hard"
    minDays=28,               # rows of history before a day can be "hard" (a full 28 days for the usual load)
    poorSleepPct=75,          # slept under this percent of the need = "poor_sleep"; a score under RD sleepScoreLow counts too
)

HV = dict(
    loadPerSet=4, hardTypes=("normal", "failure", "dropset"), e1rmMaxReps=12, matchSlackMin=45,
    trendTol=0.02, minLifts=3, minSessions=2, volumeTol=0.10, freshHeavySets=4, freshDays=2, pairMinN=8,
)
GS = dict(minDays=28, minSessions=6, over=2.0, overStressed=1.3, recovery=0.8, detrain=0.5, peakMax=1.05,
          productiveMin=1.0, trendCut=0.25)
MUSCLE_GROUP = dict(chest="push", shoulders="push", triceps="push", lats="pull", upper_back="pull", traps="pull",
                    biceps="pull", forearms="pull", quadriceps="legs", hamstrings="legs", glutes="legs", calves="legs",
                    abductors="legs", adductors="legs", abdominals="core", lower_back="core")
GROUPS = (("push", "Push"), ("pull", "Pull"), ("legs", "Legs"), ("core", "Core"))

# Rough healthy shares of 28-day load (a guide, not Garmin's targets).
FOCUS_TARGETS = (
    ("low", "Low aerobic", 0.4, 0.7),
    ("high", "High aerobic", 0.25, 0.5),
    ("an", "Anaerobic", 0.05, 0.2),
)
