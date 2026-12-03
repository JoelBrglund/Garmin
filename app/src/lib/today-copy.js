// Plain-English wording for the Today tab and the header data chip. Pure functions: no DOM, no storage.

// One line under the sessions of today's plan. `level` is the recovery verdict level from the data layer
// (summary.recovery.verdict.level: go | steady | easy | unknown). `hasHard` = a lift, a quality swim or a tempo bike is
// still planned today, so an easy day can say which session to shorten.
export function planLine(level, { required = 0, remaining = 0, hasHard = true } = {}) {
  if (!required) return "Rest day. Recovery is the plan.";
  if (!remaining) return "Today's sessions are done.";
  if (level === "go") return "Good to go. Train as planned.";
  if (level === "steady") return "Train as planned, but keep the effort controlled.";
  if (level === "easy") return hasHard ? "Go easy today. Shorten or swap the hard session." : "Go easy today. Keep the session light.";
  return "";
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

// Garmin's sleep feedback key ("NEGATIVE_LONG_BUT_NOT_ENOUGH_REM") as a short sentence. The positive/negative prefix is
// Garmin's own tag, not something to show; HRV and REM keep their capitals.
export function sleepNote(feedback, insight) {
  const clean = (k) => {
    const t = String(k || "").replace(/_\d+$/, "").replace(/^(positive|negative)_/i, "").replace(/_/g, " ").toLowerCase()
      .replace(/\brem\b/g, "REM").replace(/\bhrv\b/g, "HRV").trim();
    return t ? t[0].toUpperCase() + t.slice(1) : "";
  };
  return [clean(feedback), clean(insight)].filter(Boolean).map((t) => `${t}.`).join(" ");
}
