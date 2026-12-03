// Plain-English wording for the Today tab and the header data chip. Pure functions: no DOM, no storage.

// One line under the sessions of today's plan. Matches the planner (schedule.js), which drops extra cardio when
// readiness is below SCH.lowReadiness (55). `hasHard` = a lift, a quality swim or a tempo bike is planned today.
export function planLine(score, { required = 0, remaining = 0, hasHard = true } = {}) {
  if (!required) return "Rest day. Recovery is today's plan.";
  if (!remaining) return "Today's sessions are done.";
  if (score === null || score === undefined) return "";
  if (score >= 70) return "Good to go. Train as planned.";
  if (score >= 55) return "Train as planned and keep it controlled.";
  return hasHard ? "Go easy today. Shorten or swap the hard session." : "Go easy today. Keep the session light.";
}

// The action that goes with the readiness label in the hero (the label itself comes from RD.labels).
export function readinessAction(score) {
  if (score === null || score === undefined) return "";
  if (score >= 85) return "Ready for hard training.";
  if (score >= 70) return "Ready to train.";
  if (score >= 55) return "Take it a little easier.";
  if (score >= 40) return "Go easy today.";
  return "Rest or keep it very light.";
}

const FRIENDLY = {
  weight: "weight", sleep: "sleep", hrv: "HRV", activities: "workouts", profile: "profile",
  "daily summaries": "daily totals", "heart rate (today)": "today's heart rate", "heart rate (yesterday)": "yesterday's heart rate",
  "body battery (today)": "Body Battery", "fitness age": "fitness age", "heart rate zones": "heart rate zones", hevy: "Hevy lifts", data: "some data",
};
const upFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Turns the fetcher's DATA.errors ("weight: HTTPError: ...") into the chip text and the one-line message, or null.
export function dataIssue(errors) {
  const seen = [];
  for (const e of errors || []) {
    const raw = String(e).split(":")[0].trim();
    if (!raw) continue;
    const name = FRIENDLY[raw.toLowerCase()] || raw;
    if (!seen.includes(name)) seen.push(name);
  }
  if (!seen.length) return null;
  if (seen.length > 3) return { names: seen, chip: `${seen.length} items not updated`, message: "Several items didn't update. Everything else is current." };
  const list = seen.length === 1 ? seen[0] : `${seen.slice(0, -1).join(", ")} and ${seen[seen.length - 1]}`;
  return { names: seen, chip: seen.length === 1 ? `${upFirst(seen[0])} not updated` : `${seen.length} items not updated`, message: `${upFirst(list)} didn't update. Everything else is current.` };
}
