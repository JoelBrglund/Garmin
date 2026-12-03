// The Fitness tab: aerobic status detail, VO2 max, recovery trends, swim charts, training load, weight, fitness age.

import { trainingStatus, vo2Summary } from "../analysis.js";
import { chartCard } from "../charts.js";
import { FOCUS_TARGETS, VO } from "../config.js";
import { gaugeHtml, h, rows, stackBar, statusBadge, tile } from "../html.js";
import { DATA, state } from "../state.js";
import { css, render, section } from "../ui.js";
import {
  actColorVar,
  actDate,
  avg,
  dayDate,
  dist,
  dur,
  fmtDay,
  humanize,
  isStrength,
  isSwim,
  localToday,
  median,
  metric,
  mondayOf,
  num,
  nz,
  rolling,
  weekly
} from "../util.js";

function vo2Tiles(view) {
  const run = vo2Summary("run"), swim = vo2Summary("swim");
  if (!run.value && !swim.value) return;
  const sub = (s, extra = "") => {
    const t = s.trend, arrow = !t ? "" : t.verdict === "up" ? "↑" : t.verdict === "down" ? "↓" : "→";
    return h`${t ? `${arrow} ${t.diff > 0 ? "+" : ""}${num(t.diff, 1)} vs previous 4 weeks` : "No trend yet"}${s.stale ? h`<br>as of ${fmtDay(s.date)}` : ""}${extra}`;
  };
  const tl = (label, s, extra) => tile(label, s.value ? h`${num(s.value)}<small> ml/kg/min</small>` : "–", s.value ? sub(s, extra) : "Not enough data yet");
  section(view, h`${[tl("VO2 max · running", run), tl("VO2 max · swimming", swim, swim.pool ? ` · ${swim.pool} m pool` : "")]}`, "tiles");
}

function vo2Charts(grid, from, short) {
  const c = [css("--s1"), css("--s2")];
  // Single sessions swing a lot, so the line is the median of the last 3 sessions (same pool for swims); hover shows the single value.
  const smooth = (pts, n) => pts.map((p, i) => ({ ...p, line: median(pts.slice(Math.max(0, i - n + 1), i + 1).map((x) => x.value)) }));
  const tip = (p) => `${p.tip} · ${num(p.value, 1)}${p.long ? " (long run)" : ""}`;
  const run = vo2Summary("run"), rp = smooth(run.all, VO.smoothRun).filter((p) => p.date >= from);
  if (rp.length) chartCard(grid, "Running VO2 max", {
    type: "line", labels: rp.map((p) => short(p.date)), xName: "Run", tipLabels: rp.map(tip),
    series: [{ name: "VO2 max", color: c[0], values: rp.map((p) => p.line) }],
    yFmt: (v) => `${num(v, 1)} ml/kg/min`, axisFmt: (v) => num(v, Number.isInteger(v) ? 0 : 1), dots: rp.length < 40,
  }, "Worked out from your running pace and heart rate, the way Garmin does. Each point is the median of your last 3 runs. Going up = fitter.");
  const swim = vo2Summary("swim");
  const byPool = new Map();
  swim.all.forEach((p) => { if (!byPool.has(p.pool)) byPool.set(p.pool, []); byPool.get(p.pool).push(p); });
  let sp = [...byPool.values()].flatMap((list) => smooth(list, VO.smoothSwim)).filter((p) => p.date >= from).sort((x, y) => x.date.localeCompare(y.date));
  const counts = new Map(); sp.forEach((p) => counts.set(p.pool, (counts.get(p.pool) || 0) + 1));
  const kept = new Set([...counts].filter(([, n]) => n >= 3).map(([pool]) => pool));
  if (kept.size) sp = sp.filter((p) => kept.has(p.pool)); // a pool with 1-2 swims in view would only add stray dots
  if (sp.length) {
    const pools = [...new Set(sp.map((p) => p.pool))].sort((x, y) => y - x);
    chartCard(grid, "Swim VO2 max", {
      type: "line", labels: sp.map((p) => short(p.date)), xName: "Swim", tipLabels: sp.map(tip), connect: true,
      series: pools.map((pl, i) => ({ name: pl ? `${pl} m pool` : "Open water", color: c[i % 2], values: sp.map((p) => (p.pool === pl ? p.line : null)) })),
      yFmt: (v) => `${num(v, 1)}`, axisFmt: (v) => num(v, Number.isInteger(v) ? 0 : 1), dots: sp.length < 40,
    }, "Swim speed at a given effort, scaled to the running number. Each point is the median of your last 5 swims in that pool; drill and technique swims are left out. Read it as up, down or flat.");
  }
}

// How the last 28 days of load split into low aerobic, high aerobic and anaerobic, against rough healthy ranges.
function loadFocusRows(f) {
  if (!(f.total > 0)) return h`<p class="empty">No workouts in the last 28 days.</p>`;
  return FOCUS_TARGETS.map((t) => {
    const share = f[t.key] / f.total;
    const where = share < t.lo ? "below the usual range" : share > t.hi ? "above the usual range" : "in the usual range";
    return h`<div class="focus"><div class="focus-top"><span>${t.label}</span><span><b>${num(f[t.key])}</b> · ${num(share * 100)}% <small class="muted">${where} (${num(t.lo * 100)}–${num(t.hi * 100)}%)</small></span></div>
      <div class="meter"><span style="width:${Math.min(100, share * 100)}%;background:${css(t.colorVar)}"></span></div></div>`;
  });
}

// Last 28 days of cardio load per activity type, as a stacked bar.
function loadByActivity(day) {
  const byType = {};
  DATA.activities.filter((a) => !isStrength(a) && (dayDate(day) - dayDate(actDate(a))) / 86400000 >= 0 && (dayDate(day) - dayDate(actDate(a))) / 86400000 < 28)
    .forEach((a) => { byType[a.type] = (byType[a.type] || 0) + (a.activityTrainingLoad || 0); });
  const palette = [css("--s1"), css("--s2"), css("--s3"), css("--s4"), css("--o3"), css("--o1")];
  const typeParts = Object.entries(byType).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])
    .map(([t, v], i) => ({ label: humanize(t), value: v, color: actColorVar(t) ? css(actColorVar(t)) : palette[i % palette.length], text: num(v) }));
  return typeParts.length ? stackBar(typeParts) : h`<p class="empty">No cardio in the last 28 days.</p>`;
}

// Detailed card for the Fitness tab.
function statusDetail(view) {
  const ts = trainingStatus();
  const arrow = { up: "Improving ↑", down: "Slipping ↓", flat: "Steady →" };
  const focusRows = loadFocusRows(ts.focus);
  const sigRows = ts.signals.length
    ? rows(ts.signals.map((s) => [s.label, h`${arrow[s.verdict]}<br><span class="muted small">${s.detail}</span>`]))
    : h`<p class="empty">Not enough data yet.</p>`;
  const swimSig = ts.signals.some((s) => s.key === "swimVo2");
  section(view, h`<div class="card-head"><h2>Aerobic status</h2><span class="muted small">All cardio</span></div>
    ${statusBadge(ts, true)}<p class="note">${ts.reason}</p>
    <div class="tiles" style="margin-top:12px">
      ${tile("This week's load", num(ts.totalLoad7), h`last 7 days · <b>${num(ts.load7)}</b> cardio only`)}
      ${tile("4-week average", num(ts.totalChronic), h`per week · <b>${num(ts.chronic)}</b> cardio only`)}
      <div style="grid-column:1/-1">${tile("Load ratio", ts.ratio === null ? "–" : `${num(ts.ratio, 2)}×`, "", ts.ratio === null ? "" : gaugeHtml(ts.ratio, 0.8, 1.5, 2, `Load ratio ${num(ts.ratio, 2)} times your average, normal range 0.8 to 1.5`))}</div>
    </div>
    <details><summary>Show fitness signals</summary>
      ${sigRows}
      ${swimSig ? "" : h`<p class="note">Swim VO2 max needs at least ${VO.minN} swims of ${dist(VO.swimMinDist)}+ in the same pool in each of the last two 4-week periods.</p>`}
    </details>
    <h3 style="margin-top:14px">Load by activity · last 28 days</h3>${loadByActivity(ts.day)}
    <h3 style="margin-top:14px">Load focus · last 28 days</h3>${focusRows}
    <details><summary>How this is calculated</summary>
      <p class="note">Covers all cardio: swimming, running, cycling, walking and any other activity that isn't lifting. Lifting is judged separately so one can't hide the other. The large load numbers add every activity, as Garmin's acute and chronic load do; the load ratio and status use the cardio-only figures.</p>
      <p class="note"><b>Load</b> is Garmin's training load for every workout. The ratio compares the last 7 days with your 4-week weekly average. Very high is Overreaching, very low is Recovery or Detraining.</p>
      <p class="note"><b>Fitness trend</b> compares the last 4 weeks with the 4 weeks before. Swimming leads: swim VO2 max (swim speed per fraction of heart-rate reserve, swims over ${dist(VO.swimMinDist)}, same pool only) counts double, then SWOLF scaled to a 25 m pool, resting heart rate, HRV and running VO2 max. Improving signals give Productive or Peaking; slipping ones give Unproductive.</p>
      <p class="note"><b>Load focus</b> splits load by heart-rate zone (zones 1–2 low aerobic, 3–4 high aerobic) and by anaerobic training effect (counted at half weight).</p>
    </details>`);
}

// Resting heart rate and overnight HRV over the chosen range. t = the shared chart settings from renderTrends.
function recoveryCharts(grid, t) {
  const avgNote = (v, f) => h`<span class="muted small">avg ${nz(v) ? f(v) : "–"}</span>`;
  const rhr = t.days.map((d) => d.rhr);
  chartCard(grid, "Resting heart rate", {
    type: "line", labels: t.labels, tipLabels: t.tipLabels, yFmt: (v) => `${num(v)} bpm`, headRight: avgNote(avg(rhr), (v) => `${num(v)} bpm`),
    series: [{ name: "Daily", color: t.c1, values: rhr }, { name: "7-day average", color: t.c2, values: rolling(rhr) }],
  }, "A falling trend over weeks means your heart is getting fitter.");
  const hrvVals = t.days.map((d) => d.hrv?.avg);
  chartCard(grid, "Overnight HRV", {
    type: "line", labels: t.labels, tipLabels: t.tipLabels, yFmt: (v) => `${num(v)} ms`, headRight: avgNote(avg(hrvVals), (v) => `${num(v)} ms`),
    series: [{ name: "Nightly", color: t.c1, values: hrvVals }, { name: "7-day average", color: t.c2, values: t.days.map((d) => d.hrv?.weekly) }],
    band: { lo: t.days.map((d) => d.hrv?.low), hi: t.days.map((d) => d.hrv?.high) },
  }, "Shaded area = your normal range. A rising 7-day average means you're handling training well.");
}

// Swimming: pace and SWOLF per swim.
function swimCharts(grid, t) {
  const swims = DATA.activities.filter((a) => isSwim(a) && a.averageSpeed && actDate(a) >= t.from).reverse();
  if (!swims.length) return;
  const per = metric() ? 100 : 91.44, unit = metric() ? "/100 m" : "/100 yd";
  const sl = swims.map((a) => t.short(actDate(a))), st = swims.map((a) => `${fmtDay(actDate(a))} · ${dist(a.distance)}`);
  chartCard(grid, "Swim pace", {
    type: "line", labels: sl, tipLabels: st, xName: "Swim", dots: swims.length < 40,
    series: [{ name: "Pace", color: t.c1, values: swims.map((a) => per / a.averageSpeed) }],
    yFmt: (v) => `${dur(v, "clock")} ${unit}`, axisFmt: (v) => dur(v, "clock"),
  }, `Average pace while swimming (${unit}). Lower = faster.`);
  const swolf = swims.map((a) => a.averageSwolf || null);
  if (swolf.some(nz)) chartCard(grid, "SWOLF", {
    type: "line", labels: sl, tipLabels: st, xName: "Swim", dots: swims.length < 40,
    series: [{ name: "SWOLF", color: t.c1, values: swolf }],
  }, "Strokes plus seconds per length. Lower = more efficient technique.");
}

// Garmin training load added up per week.
function weeklyLoadChart(grid, t) {
  // Start at the chosen range or the first recorded workout, whichever is later.
  const firstAct = DATA.activities.length ? actDate(DATA.activities[DATA.activities.length - 1]) : t.from;
  const startWk = mondayOf(firstAct > t.from ? firstAct : t.from);
  const nWeeks = Math.max(1, Math.round((dayDate(mondayOf(localToday())) - dayDate(startWk)) / 604800000) + 1);
  const load = weekly(DATA.activities, (a) => a.activityTrainingLoad, nWeeks);
  chartCard(grid, "Training load per week", {
    type: "bar", labels: load.map((w) => t.short(w.s)), tipLabels: load.map((w) => `Week of ${fmtDay(w.s)}`), xName: "Week",
    series: [{ name: "Load", color: t.c1, values: load.map((w) => w.v) }],
  }, "Garmin's training load for all workouts added up. Increase it gradually; this week may be incomplete.");
}

function weightChart(grid, t) {
  const wDays = DATA.days.filter((d) => d.weightKg && d.date >= t.from);
  if (wDays.length) chartCard(grid, "Weight", {
    type: "line", labels: wDays.map((d) => t.short(d.date)), tipLabels: wDays.map((d) => fmtDay(d.date)),
    series: [{ name: "Weight", color: t.c1, values: wDays.map((d) => metric() ? d.weightKg : d.weightKg * 2.20462) }],
    yFmt: (v) => `${num(v, 1)} ${metric() ? "kg" : "lb"}`, dots: wDays.length < 40,
  });
}

function fitnessAgeCard(grid) {
  const fa = DATA.fitnessAge;
  if (!fa) return;
  const comp = fa.components || {};
  section(grid, h`<h2>Fitness age</h2><div class="hero"><div class="value">${num(fa.fitnessAge, 1)}<small> years</small></div>
      <div class="muted">Actual age ${num(fa.chronologicalAge)}${fa.previousFitnessAge && fa.previousFitnessAge !== fa.fitnessAge ? ` · previously ${num(fa.previousFitnessAge, 1)}` : ""}</div></div>
      ${rows([
        ["Vigorous days per week", comp.vigorousDaysAvg ? num(comp.vigorousDaysAvg.value, 1) : null],
        ["Vigorous minutes per week", comp.vigorousMinutesAvg ? num(comp.vigorousMinutesAvg.value) : null],
        ["Resting heart rate", comp.rhr ? `${num(comp.rhr.value)} bpm` : null],
        ["BMI", comp.bmi ? h`${num(comp.bmi.value, 1)}${comp.bmi.targetValue ? h` <span class="muted">(target ${num(comp.bmi.targetValue, 1)})</span>` : ""}` : null],
      ])}`);
}

function heartRateZonesCard(grid) {
  const z = (DATA.hrZones || [])[0];
  if (!z) return;
  const floors = [z.zone1Floor, z.zone2Floor, z.zone3Floor, z.zone4Floor, z.zone5Floor, z.maxHeartRateUsed];
  section(grid, h`<h2>Heart rate zones</h2>${rows([1, 2, 3, 4, 5].map((i) => [`Zone ${i}`, `${floors[i - 1]}–${floors[i] - (i < 5 ? 1 : 0)} bpm`]))}
      <p class="note">Based on max heart rate ${num(z.maxHeartRateUsed)} bpm (${humanize(z.trainingMethod)}), resting ${num(z.restingHeartRateUsed)} bpm.</p>`);
}

export function renderTrends(view) {
  const chips = section(view, h`${[[30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "1 year"]].map(([v, t]) =>
    h`<button class="chip ${state.range === v ? "active" : ""}" data-range="${v}">${t}</button>`)}`, "chips");
  chips.querySelectorAll(".chip").forEach((b) => b.onclick = () => { state.range = +b.dataset.range; render(); });

  statusDetail(view);

  const days = DATA.days.slice(-state.range);
  const from = days[0].date;
  const short = (s) => fmtDay(s, { day: "numeric", month: "short" });
  const t = { days, from, short, labels: days.map((d) => short(d.date)), tipLabels: days.map((d) => fmtDay(d.date)), c1: css("--s1"), c2: css("--s2") };
  vo2Tiles(view);
  const grid = section(view, h``, "grid2");
  recoveryCharts(grid, t);
  vo2Charts(grid, from, short);
  swimCharts(grid, t);
  weeklyLoadChart(grid, t);
  weightChart(grid, t);
  fitnessAgeCard(grid);
  heartRateZonesCard(grid);
}
