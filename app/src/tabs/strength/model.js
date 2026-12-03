// Strength tab model: turns summary.strength (docs/DATA.md) into what the view shows. Pure: no DOM, no storage.
// The numbers are worked out in Python (fetch/calc_strength.py); this file only formats, groups and words them.
import { GROUPS, HV, MUSCLE_GROUP } from "../../lib/config.js";
import { fmtDay, humanize, metric, num } from "../../lib/util.js";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const LB = 2.20462;

/** The strength block, or null when Hevy has not delivered anything usable. */
export const strengthOf = (data) => (data && data.summary && data.summary.strength) || null;

/** A weight in the chosen unit: "62.5 kg", "138 lb". */
export const kgText = (kg) => (!isNum(kg) ? "–" : metric() ? `${num(kg, kg % 1 ? 1 : 0)} kg` : `${num(kg * LB, 0)} lb`);
/** Volume (weight x reps) in tonnes or pounds. */
export const volumeText = (kg) => (!isNum(kg) ? "–" : metric() ? `${num(kg / 1000, 1)} t` : `${num(kg * LB)} lb`);
export const weightUnit = () => (metric() ? "kg" : "lb");
export const toUnit = (kg) => (metric() ? kg : kg * LB);

const TREND = { up: "Improving", down: "Slipping", flat: "Steady" };

/** The hero: status word and reason, this week, and load against the 4-week average. */
export function heroModel(st) {
  const g = st.gym_status || {}, w = st.this_week || {};
  return {
    label: g.label || "No status", tone: g.tone || "", reason: g.reason || "",
    week: { sessions: num(w.sessions || 0), sets: num(w.hard_sets || 0), volume: volumeText(w.volume_kg || 0) },
    load: { d7: isNum(g.load_7d) ? num(g.load_7d) : "–", avg: isNum(g.weekly_avg_28d) ? num(g.weekly_avg_28d) : "–", ratio: isNum(g.ratio) ? g.ratio : null, sessions28: g.sessions_28d || 0 },
    signals: (g.signals || []).map((x) => ({ label: x.label, word: TREND[x.verdict] || "Steady", detail: x.detail })),
    lifts: (g.lifts || []).map((l) => ({ name: l.name, now: kgText(l.e1rm_now_kg), before: `was ${kgText(l.e1rm_before_kg)}` })),
  };
}

/** Where the load ratio sits on a 0 to 2 track, with the normal band 0.8 to 1.5 (same band as the old gauge). */
export const RATIO = { max: 2, from: 0.8, to: 1.5 };
export function ratioTrack(ratio) {
  if (!isNum(ratio)) return null;
  const pct = (v) => Math.round((Math.max(0, Math.min(RATIO.max, v)) / RATIO.max) * 100);
  const word = ratio < RATIO.from ? "below your usual" : ratio > RATIO.to ? "above your usual" : "in your usual range";
  return { pct: pct(ratio), from: pct(RATIO.from), to: pct(RATIO.to), word, label: `Gym load ${num(ratio, 2)} times your average, ${word}. Usual range ${RATIO.from} to ${RATIO.to}.` };
}

/** Muscle balance: the four groups as sets per week, plus every muscle sorted by sets (28 days / 4). */
export function balanceModel(st) {
  const m = st.muscle_sets_28d || { groups: {}, muscles: {} };
  const groups = GROUPS.map(([key, label, color]) => ({ key, label, color, perWeek: (m.groups[key] || 0) / 4, total: m.groups[key] || 0 }));
  const total = groups.reduce((t, g) => t + g.total, 0);
  const muscles = Object.entries(m.muscles || {}).sort((a, b) => b[1] - a[1]);
  const top = muscles.length ? muscles[0][1] : 1;
  return {
    empty: total <= 0, groups,
    muscles: muscles.map(([key, v]) => ({ key, label: humanize(key), perWeek: v / 4, share: v / top, color: (GROUPS.find((g) => g[0] === MUSCLE_GROUP[key]) || GROUPS[0])[2] })),
  };
}

/** Lift chips: lifts with at least two sessions, most sessions first, at most 8. */
export function liftChoices(st) {
  return (st.lifts || []).filter((l) => (l.points || []).length >= 2).sort((a, b) => b.points.length - a.points.length).slice(0, 8);
}
export const pickLift = (lifts, key) => lifts.find((l) => l.key === key) || lifts[0] || null;

/** Chart series for one lift: dates, 1RM in the chosen unit, and the table rows. */
export function liftSeries(lift) {
  const pts = lift.points;
  const best = Math.max(...pts.map((p) => p.e1rm_kg));
  return {
    dates: pts.map((p) => p.date), values: pts.map((p) => toUnit(p.e1rm_kg)), best,
    rows: pts.map((p) => ({ date: p.date, e1rm: kgText(p.e1rm_kg), set: `${kgText(p.kg)} × ${p.reps}` })),
  };
}

/** Personal records, newest first as sent. */
export const recordRows = (st) => (st.records || []).map((r) => ({ name: r.name, main: `${kgText(r.kg)} × ${r.reps}`, sub: `1RM ${kgText(r.e1rm_kg)}, ${fmtDay(r.date, { day: "numeric", month: "short" })}` }));

const SUFFIX = /, (after .+)$/;
const DIGITS = { ms: 1, bpm: 1 };
/** "Recovery after lifting": rows grouped by condition ("after lifting", "after heavy leg days"). */
export function afterModel(st) {
  const groups = new Map();
  for (const r of st.after_lifting || []) {
    const m = SUFFIX.exec(r.label || "");
    const cond = m ? m[1] : "after lifting", measure = (r.label || "").replace(SUFFIX, "");
    const digits = DIGITS[r.unit] ?? 2;
    let value, sub;
    if (r.enough_data) {
      const diff = isNum(r.diff_pct) ? Math.abs(r.diff_pct) : 0;
      const verdict = r.better === null || r.better === undefined || diff === 0 ? "No difference" : `${num(diff, 1)}% ${r.better ? "better" : "worse"}`;
      value = `${num(r.mean_after, digits)} vs ${num(r.mean_other, digits)} ${r.unit}`;
      sub = `${verdict} (${r.n_after} vs ${r.n_other} ${/^Swim/.test(r.label) ? "swims" : "days"})`;
    } else {
      value = null;
      sub = `Needs more data: ${r.n_after} vs ${r.n_other} ${/^Swim/.test(r.label) ? "swims" : "days"}, ${r.min_n || HV.pairMinN} or more in each`;
    }
    if (!groups.has(cond)) groups.set(cond, []);
    groups.get(cond).push({ label: measure, value, sub, good: r.enough_data ? r.better === true : null });
  }
  return [...groups].map(([cond, rows]) => ({ cond: cond[0].toUpperCase() + cond.slice(1), rows }));
}

/** Muscle freshness: per group, how long since it was worked hard and whether it counts as fresh again. */
export function freshRows(st) {
  return (st.freshness || []).map((f) => {
    const d = f.days_since;
    const when = !isNum(d) ? "No hard sets logged yet" : d === 0 ? "Worked hard today" : d === 1 ? "Worked hard yesterday" : `Worked hard ${d} days ago`;
    return { key: f.key, label: f.label, when, fresh: !!f.fresh, word: f.fresh ? "Fresh" : "Recovering" };
  });
}

/** Everything the "How this is calculated" fold says, with the constants from config.js. */
export const howText = () => [
  `Gym load is the number of hard sets (warm-ups excluded) times ${HV.loadPerSet}. The ratio compares the last 7 days with your 4-week weekly average.`,
  `Progress compares the best estimated one-rep max (1RM) on each lift over the last 4 weeks with the 4 weeks before. The estimate is weight × (1 + reps ÷ 30), from sets of ${HV.e1rmMaxReps} reps or fewer. Lifts count double and weekly hard sets count once.`,
  "Volume is weight × reps over all hard sets.",
  "Gym status is judged separately from aerobic status. Your swimming can improve while your lifts do not, and the reverse.",
];
