// Plain-English notes for "How this is worked out". Kept as data so a test can check the wording rules.
export const HOW_NOTES = [
  "Training status is an estimate. Garmin does not share its own status with this dashboard, so it is worked out here from your training load and from signs of fitness: running and swim VO2 max, SWOLF, resting heart rate and HRV. Each sign compares the last 4 weeks with the 4 weeks before.",
  "Load is Garmin's training load number for each workout. The load ratio divides your cardio load of the last 7 days by your weekly average over 4 weeks. A very high ratio gives Overreaching. A very low one gives Recovery or Detraining. Lifting is judged on the Strength tab, so it cannot hide a drop in cardio.",
  "VO2 max is how much oxygen your body can use at full effort. It is estimated from your running pace against your heart rate, the way Garmin does it. Swim VO2 max is an index of swim speed at a given effort. It shows direction only, so read it as up, down or steady.",
  "Running efficiency is the distance you cover per heartbeat. Only runs of at least 10 minutes and 1 km count. A higher number at the same effort means you run more efficiently.",
  "SWOLF adds the strokes and the seconds it takes to swim one length. Lower is better. Swim pace and SWOLF charts run downwards so a better swim always sits higher.",
  "Load focus splits your last 28 days of load by heart rate zone. Zones 1 and 2 count as low aerobic, zones 3 and 4 as high aerobic. Anaerobic comes from Garmin's anaerobic training effect and counts at half weight. The ticks mark the usual range.",
  "Up and Down on a tile mean the last 4 weeks differ from the 4 weeks before by more than about 2%. Steady means they are close. Green marks a change for the better, amber a change for the worse.",
];
