// The monthly summary: when it is due, the "seen" memory, and the rows the sheet draws from `summary.monthly`.
// Pure, apart from the two storage functions, which run only when called (never at import) and never throw.
import { dur, nz, num, weight } from "./util.js";

export const SEEN_KEY = "monthly-seen";
export const WINDOW_DAYS = 3;

/** The month before the one `todayISO` is in, as "YYYY-MM". */
export function prevMonthKey(todayISO) {
  const y = +todayISO.slice(0, 4), m = +todayISO.slice(5, 7);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** True when the summary can be shown today: days 1 to 3 of a month, and it is about the month that just ended. */
export function monthlyShown(todayISO, monthly) {
  return !!monthly && !monthly.reason && +todayISO.slice(8, 10) <= WINDOW_DAYS && monthly.month === prevMonthKey(todayISO);
}

/** True when the sheet should open by itself: it can be shown and this device has not shown that month yet. */
export const monthlyDue = (todayISO, seenKey, monthly) => monthlyShown(todayISO, monthly) && seenKey !== monthly.month;

export function readSeen() {
  try { return localStorage.getItem(SEEN_KEY); } catch { return null; }
}
export function markSeen(key) {
  try { localStorage.setItem(SEEN_KEY, key); } catch { /* storage may be missing: the sheet may then open again, nothing breaks */ }
}

export const monthName = (key) => new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });

// How each reading is written. `fmt(v)` gives the figure and its unit.
const FMT = {
  workouts: (v) => [num(v), ""],
  load: (v) => [num(v), ""],
  sleep: (v) => [dur(v), ""],
  hrv: (v) => [num(v), "ms"],
  rhr: (v) => [num(v), "bpm"],
  vo2_run: (v) => [num(v, 1), ""],
  vo2_swim: (v) => [num(v, 1), ""],
  run_efficiency: (v) => [num(v, 3), "m/beat"],
  weight: (v) => [weight(v), ""],
};
const TIME = (v) => dur(v);

/** "good", "warning" or "" for a change: colour follows meaning only, and only where Python gave a judgement. */
export function tone(r) {
  if (r.better === null || r.better === undefined || !r.direction || r.direction === "flat") return "";
  return (r.direction === "up") === r.better ? "good" : "warning";
}

function change(r, prevLabel) {
  if (!r.direction) return "";
  if (r.direction === "flat") return `Same as ${prevLabel}`;
  const [n, u] = FMT[r.key](Math.abs(r.delta));
  return `${r.direction === "up" ? "Up" : "Down"} ${n}${u ? ` ${u}` : ""} from ${prevLabel}`;
}

/** Tiles for the sheet: { key, label, value, unit, note, change, tone }. Time and sleep score ride along as notes. */
export function monthlyRows(m) {
  const prevLabel = monthName(prevMonthKey(`${m.month}-01`));
  const by = Object.fromEntries(m.readings.map((r) => [r.key, r]));
  const note = { workouts: by.time && nz(by.time.value) ? TIME(by.time.value) : "", sleep: by.sleep_score && nz(by.sleep_score.value) ? `Score ${num(by.sleep_score.value)}` : "" };
  return m.readings.filter((r) => FMT[r.key] && nz(r.value)).map((r) => {
    const [value, unit] = FMT[r.key](r.value);
    return { key: r.key, label: r.label, value, unit, note: note[r.key] || "", change: change(r, prevLabel), tone: tone(r) };
  });
}

/** The quiet line about missing days, only under 90 percent. */
export const gapNote = (m) => (m.days_with_data / m.days_in_month < 0.9 ? `${m.days_with_data} of ${m.days_in_month} days with data` : "");
