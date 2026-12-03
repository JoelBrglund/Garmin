// The Fitness tab: aerobic status detail, VO2 max, recovery trends, swim charts, training load, weight, fitness age.

import { runEfficiency, trainingStatus, vo2Summary } from "../analysis.js";
import { chartCard } from "../charts.js";
import { FOCUS_TARGETS, VO } from "../config.js";
import { foldCard, folds, openFold } from "../fold.js";
import { gaugeHtml, h, rows, setHtml, stackBar, statusBadge, tile } from "../html.js";
import { sparkHtml } from "../spark.js";
import { DATA, state } from "../state.js";
import { css, render, section, sectionTitle } from "../ui.js";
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

// The wording under a trend number: a status dot and word, then the comparison. digits = decimals of the difference.
function trendSub(t, digits, extra = "") {
  const word = !t ? "" : t.verdict === "up" ? `Up ${num(Math.abs(t.diff), digits)}` : t.verdict === "down" ? `Down ${num(Math.abs(t.diff), digits)}` : "Steady";
  const tone = !t ? "" : t.verdict === "up" ? "good" : t.verdict === "down" ? "warning" : "";
  return !t ? h`No trend yet${extra}` : h`<span class="status ${tone}">${word}</span> on the previous 4 weeks${extra}`;
}
// A VO2 max or efficiency number that is not from the last 6 weeks says when it is from.
const asOf = (s) => (s.stale ? h`<br>As of ${fmtDay(s.date)}` : "");

// The VO2 max points shown in the range: running, and swimming (only pools with 3+ swims in view). Single sessions swing a lot, so
// each line value is the median of the last few sessions (same pool for swims); the single value is kept for the hover text.
function vo2Series(from) {
  const smooth = (pts, n) => pts.map((p, i) => ({ ...p, line: median(pts.slice(Math.max(0, i - n + 1), i + 1).map((x) => x.value)) }));
  const rp = smooth(vo2Summary("run").all, VO.smoothRun).filter((p) => p.date >= from);
  const byPool = new Map();
  vo2Summary("swim").all.forEach((p) => { if (!byPool.has(p.pool)) byPool.set(p.pool, []); byPool.get(p.pool).push(p); });
  let sp = [...byPool.values()].flatMap((list) => smooth(list, VO.smoothSwim)).filter((p) => p.date >= from).sort((x, y) => x.date.localeCompare(y.date));
  const counts = new Map(); sp.forEach((p) => counts.set(p.pool, (counts.get(p.pool) || 0) + 1));
  const kept = new Set([...counts].filter(([, n]) => n >= 3).map(([pool]) => pool));
  if (kept.size) sp = sp.filter((p) => kept.has(p.pool)); // a pool with 1-2 swims in view would only add stray dots
  return { rp, sp };
}

function vo2Charts(grid, vo) {
  const c = [css("--s1"), css("--s2")];
  const tip = (p) => `${p.tip}, ${num(p.value, 1)}${p.long ? " (long run)" : ""}`;
  const { rp, sp } = vo, short = vo.short;
  if (rp.length) chartCard(grid, "Running VO2 max", {
    type: "line", labels: rp.map((p) => short(p.date)), xName: "Run", tipLabels: rp.map(tip), fold: { id: "fold-run-vo2" },
    series: [{ name: "VO2 max", color: c[0], values: rp.map((p) => p.line) }],
    yFmt: (v) => `${num(v, 1)} ml/kg/min`, axisFmt: (v) => num(v, Number.isInteger(v) ? 0 : 1), dots: rp.length < 40,
  }, "Worked out from your running pace and heart rate, the way Garmin does. Each point is the median of your last 3 runs. Higher means fitter.");
  if (sp.length) {
    const pools = [...new Set(sp.map((p) => p.pool))].sort((x, y) => y - x);
    chartCard(grid, "Swim VO2 max", {
      type: "line", labels: sp.map((p) => short(p.date)), xName: "Swim", tipLabels: sp.map(tip), connect: true, endLabel: false, fold: { id: "fold-swim-vo2" },
      series: pools.map((pl, i) => ({ name: pl ? `${pl} m pool` : "Open water", color: c[i % 2], values: sp.map((p) => (p.pool === pl ? p.line : null)) })),
      yFmt: (v) => `${num(v, 1)}`, axisFmt: (v) => num(v, Number.isInteger(v) ? 0 : 1), dots: sp.length < 40,
    }, "Swim speed at a given effort, scaled to the running number. Each point is the median of your last 5 swims in that pool. Drill and technique swims are left out. Read it as up, down or flat.");
  }
}

// Running efficiency per run: metres per heartbeat, each point the median of the last 3 runs (same smoothing as running VO2 max).
function effSeries(from) {
  const all = runEfficiency().all;
  return all.map((p, i) => ({ ...p, line: median(all.slice(Math.max(0, i - VO.smoothRun + 1), i + 1).map((x) => x.value)) })).filter((p) => p.date >= from);
}
function effChart(grid, pts, short) {
  if (!pts.length) return;
  chartCard(grid, "Running efficiency", {
    type: "line", labels: pts.map((p) => short(p.date)), xName: "Run", tipLabels: pts.map((p) => `${p.tip}, ${num(p.value, 2)} m/beat`), fold: { id: "fold-run-eff" },
    series: [{ name: "Metres per beat", color: css("--s1"), values: pts.map((p) => p.line) }],
    yFmt: (v) => `${num(v, 2)} m/beat`, axisFmt: (v) => num(v, 2), dots: pts.length < 40,
  }, "Metres you cover per heartbeat. A higher number at the same effort means you run more efficiently. Each point is the median of your last 3 runs.");
}

// How the last 28 days of load split into low aerobic, high aerobic and anaerobic. The bar shows your share; the two ticks mark the usual range.
function loadFocusRows(f) {
  if (!(f.total > 0)) return h`<p class="empty">No workouts in the last 28 days.</p>`;
  return FOCUS_TARGETS.map((t) => {
    const share = f[t.key] / f.total;
    const where = share < t.lo ? "Below" : share > t.hi ? "Above" : "Within";
    return h`<div class="focus"><div class="focus-top"><span>${t.label}</span><span><b>${num(f[t.key])}</b> load, ${num(share * 100)}%</span></div>
      <div class="meter ranged"><span style="width:${Math.min(100, share * 100)}%;background:${css(t.colorVar)}"></span><i class="meter-tick" style="left:${t.lo * 100}%"></i><i class="meter-tick" style="left:${t.hi * 100}%"></i></div>
      <div class="muted small">${where} the usual range of ${num(t.lo * 100)}–${num(t.hi * 100)}%</div></div>`;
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

// The training load card (the verdict itself sits at the top of the tab, in "At a glance").
function statusDetail(view, ts) {
  const word = { up: h`<span class="status good">Improving</span>`, down: h`<span class="status warning">Slipping</span>`, flat: h`<span class="status">Steady</span>` };
  const sigRows = ts.signals.length
    ? rows(ts.signals.map((s) => [s.label, h`${word[s.verdict]}<br><span class="muted small">${s.detail}</span>`]))
    : h`<p class="empty">Not enough data yet.</p>`;
  const swimSig = ts.signals.some((s) => s.key === "swimVo2");
  section(view, h`<div class="card-head"><h2>Cardio load</h2></div>
    <div class="tiles">
      ${tile("Load, last 7 days", num(ts.totalLoad7), h`<b>${num(ts.load7)}</b> of it from cardio`)}
      ${tile("Weekly average, 4 weeks", num(ts.totalChronic), h`<b>${num(ts.chronic)}</b> of it from cardio`)}
      <div style="grid-column:1/-1">${tile("Cardio load ratio", ts.ratio === null ? "–" : `${num(ts.ratio, 2)}×`, "", ts.ratio === null ? "" : gaugeHtml(ts.ratio, 0.8, 1.5, 2, `Load ratio ${num(ts.ratio, 2)} times your average, normal range 0.8 to 1.5`))}</div>
    </div>
    <details><summary>Fitness signals behind the status</summary>
      ${sigRows}
      ${swimSig ? "" : h`<p class="note">Swim VO2 max needs at least ${VO.minN} swims of ${dist(VO.swimMinDist)} or more in the same pool in each of the last two 4-week periods.</p>`}
    </details>
    <h3 class="sub-head">Load by activity, last 28 days</h3>${loadByActivity(ts.day)}
    <h3 class="sub-head">Load focus, last 28 days</h3>${loadFocusRows(ts.focus)}
    <details><summary>How this is calculated</summary>
      <p class="note">This card covers swimming, running, cycling, walking and any other cardio. Lifting is judged on its own so one cannot hide the other. The two large load numbers add every activity, as Garmin's acute and chronic load do. The load ratio and the status use cardio only.</p>
      <p class="note"><b>Load</b> is Garmin's training load for each workout. The ratio compares the last 7 days with your weekly average over 4 weeks. A very high ratio gives Overreaching. A very low one gives Recovery or Detraining.</p>
      <p class="note"><b>Fitness trend</b> compares the last 4 weeks with the 4 weeks before. Swim VO2 max counts double (swim speed per share of heart-rate reserve, swims over ${dist(VO.swimMinDist)}, same pool only). SWOLF scaled to a 25 m pool, resting heart rate, HRV and running VO2 max count once. Mostly improving signals give Productive or Peaking. Mostly slipping ones give Unproductive.</p>
      <p class="note"><b>Load focus</b> splits load by heart-rate zone (zones 1 and 2 are low aerobic, zones 3 and 4 high aerobic) and by anaerobic training effect, which counts at half weight.</p>
    </details>`);
}

// Resting heart rate and overnight HRV over the chosen range. t = the shared chart settings from renderTrends.
function recoveryCharts(grid, t) {
  const avgNote = (v, f) => h`<span class="muted small">Average ${nz(v) ? f(v) : "–"}</span>`;
  const rhr = t.days.map((d) => d.rhr);
  chartCard(grid, "Resting heart rate", {
    type: "line", labels: t.labels, tipLabels: t.tipLabels, fold: { id: "fold-rhr" }, yFmt: (v) => `${num(v)} bpm`, headRight: avgNote(avg(rhr), (v) => `${num(v)} bpm`),
    series: [{ name: "Daily", color: t.c1, thin: true, values: rhr }, { name: "7-day average", color: t.c2, values: rolling(rhr) }],
  }, "A falling trend over weeks means your heart is getting fitter.");
  const hrvVals = t.days.map((d) => d.hrv?.avg);
  chartCard(grid, "Overnight HRV", {
    type: "line", labels: t.labels, tipLabels: t.tipLabels, fold: { id: "fold-hrv" }, yFmt: (v) => `${num(v)} ms`, headRight: avgNote(avg(hrvVals), (v) => `${num(v)} ms`),
    series: [{ name: "Nightly", color: t.c1, thin: true, values: hrvVals }, { name: "7-day average", color: t.c2, values: t.days.map((d) => d.hrv?.weekly) }],
    band: { lo: t.days.map((d) => d.hrv?.low), hi: t.days.map((d) => d.hrv?.high) },
  }, "The shaded area is your normal range. A rising 7-day average means you are handling training well.");
}

// Swimming: pace and SWOLF per swim.
function swimCharts(grid, t) {
  const swims = DATA.activities.filter((a) => isSwim(a) && a.averageSpeed && actDate(a) >= t.from).reverse();
  if (!swims.length) return;
  const per = metric() ? 100 : 91.44, unit = metric() ? "/100 m" : "/100 yd";
  const sl = swims.map((a) => t.short(actDate(a))), st = swims.map((a) => `${fmtDay(actDate(a))}, ${dist(a.distance)}`);
  chartCard(grid, "Swim pace", {
    type: "line", labels: sl, tipLabels: st, xName: "Swim", dots: swims.length < 40, fold: { id: "fold-swim-pace" },
    series: [{ name: "Pace", color: t.c1, values: swims.map((a) => per / a.averageSpeed) }],
    yFmt: (v) => `${dur(v, "clock")} ${unit}`, axisFmt: (v) => dur(v, "clock"),
  }, `Average pace while swimming (${unit}). Lower is faster.`);
  const swolf = swims.map((a) => a.averageSwolf || null);
  if (swolf.some(nz)) chartCard(grid, "SWOLF", {
    type: "line", labels: sl, tipLabels: st, xName: "Swim", dots: swims.length < 40, fold: { id: "fold-swolf" },
    series: [{ name: "SWOLF", color: t.c1, values: swolf }],
  }, "Strokes plus seconds per length. Lower means more efficient technique.");
}

// Garmin training load added up per week, from the chosen range or the first recorded workout, whichever is later.
function weeklyLoadData(t) {
  const firstAct = DATA.activities.length ? actDate(DATA.activities[DATA.activities.length - 1]) : t.from;
  const startWk = mondayOf(firstAct > t.from ? firstAct : t.from);
  const nWeeks = Math.max(1, Math.round((dayDate(mondayOf(localToday())) - dayDate(startWk)) / 604800000) + 1);
  return weekly(DATA.activities, (a) => a.activityTrainingLoad, nWeeks);
}

function weeklyLoadChart(grid, t, load) {
  chartCard(grid, "Training load per week", {
    type: "bar", labels: load.map((w) => t.short(w.s)), tipLabels: load.map((w) => `Week of ${fmtDay(w.s)}`), xName: "Week", fold: { id: "fold-load" }, barFmt: (v) => num(v),
    series: [{ name: "Load", color: t.c1, values: load.map((w) => w.v) }],
  }, "Garmin's training load for all workouts, added up per week. Raise it gradually. The current week may be incomplete.");
}

const weightDays = (t) => DATA.days.filter((d) => d.weightKg && d.date >= t.from);
const weightVal = (d) => (metric() ? d.weightKg : d.weightKg * 2.20462);

function weightChart(grid, t) {
  const wDays = weightDays(t);
  if (wDays.length) chartCard(grid, "Weight", {
    type: "line", labels: wDays.map((d) => t.short(d.date)), tipLabels: wDays.map((d) => fmtDay(d.date)), fold: { id: "fold-weight" },
    series: [{ name: "Weight", color: t.c1, values: wDays.map(weightVal) }],
    yFmt: (v) => `${num(v, 1)} ${metric() ? "kg" : "lb"}`, dots: wDays.length < 40,
  });
}

function fitnessAgeCard(grid) {
  const fa = DATA.fitnessAge;
  if (!fa) return;
  const comp = fa.components || {};
  const { body } = foldCard(grid, { id: "fold-fitness-age", title: "Fitness age", value: h`${num(fa.fitnessAge, 1)} years` });
  setHtml(body, h`<div class="hero"><div class="value">${num(fa.fitnessAge, 1)}<small> years</small></div>
      <div class="muted">Actual age ${num(fa.chronologicalAge)}${fa.previousFitnessAge && fa.previousFitnessAge !== fa.fitnessAge ? `, previously ${num(fa.previousFitnessAge, 1)}` : ""}</div></div>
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
  const { body } = foldCard(grid, { id: "fold-zones", title: "Heart rate zones", value: `Max ${num(z.maxHeartRateUsed)} bpm` });
  setHtml(body, h`${rows([1, 2, 3, 4, 5].map((i) => [`Zone ${i}`, `${floors[i - 1]}–${floors[i] - (i < 5 ? 1 : 0)} bpm`]))}
      <p class="note">Based on a max heart rate of ${num(z.maxHeartRateUsed)} bpm (${humanize(z.trainingMethod)}) and a resting rate of ${num(z.restingHeartRateUsed)} bpm.</p>`);
}

// One "At a glance" tile: label, value, change, sparkline. A button that jumps to its chart when that chart exists.
function glanceTile(label, value, sub, spark, target) {
  const body = h`<div class="label">${label}</div><div class="value">${value}</div>${sub ? h`<div class="sub">${sub}</div>` : ""}${spark}`;
  return target ? h`<button type="button" class="tile glance-tile" data-fold="${target}" aria-controls="${target}">${body}</button>` : h`<div class="tile glance-tile">${body}</div>`;
}

// The answer to "am I getting fitter": the status word, why, and how many of the fitness signals point each way.
function verdictHtml(ts) {
  const n = ts.signals.length, count = (v) => ts.signals.filter((s) => s.verdict === v).length;
  return h`<div class="verdict">${statusBadge(ts, true)}<p class="note">${ts.reason}</p>
    ${n ? h`<p class="muted small">${count("up")} of ${n} signals improving, ${count("flat")} steady, ${count("down")} slipping.</p>` : ""}</div>`;
}

// The key signals in one grid, fitness first, then recovery and body. Values and wording are the ones the charts and the status use.
function glanceTiles(view, t, ts, vo, load) {
  const has = (id) => (view.querySelector(`#${id}`) ? id : null);
  const last = (vals) => { const v = vals.filter(nz); return v.length ? v[v.length - 1] : null; };
  const tiles = [], spark = (vals, name, fmt) => sparkHtml(vals, { color: t.c1, name, fmt });
  const vo2Tile = (label, s, pts, id, extra) => tiles.push(glanceTile(label,
    s.value ? h`${num(s.value)}<small> ml/kg/min</small>` : "–", s.value ? h`${trendSub(s.trend, 1)}${asOf(s)}${extra}` : "Not enough data yet",
    spark(pts.map((p) => p.line), label, (v) => num(v, 1)), has(id)));
  const run = vo2Summary("run"), swim = vo2Summary("swim");
  if (run.value || swim.value) {
    vo2Tile("Running VO2 max", run, vo.rp, "fold-run-vo2", "");
    const lastPool = vo.sp.length ? vo.sp[vo.sp.length - 1].pool : null;
    vo2Tile("Swim VO2 max", swim, vo.sp.filter((p) => p.pool === lastPool), "fold-swim-vo2", swim.pool ? h`<br>${swim.pool} m pool` : "");
  }
  const eff = runEfficiency();
  if (eff.value) tiles.push(glanceTile("Running efficiency", h`${num(eff.value, 2)}<small> m/beat</small>`, h`${trendSub(eff.trend, 2)}${asOf(eff)}`,
    spark(vo.eff.map((p) => p.line), "Running efficiency", (v) => `${num(v, 2)} m/beat`), has("fold-run-eff")));
  const swims = DATA.activities.filter((a) => isSwim(a) && a.averageSpeed && actDate(a) >= t.from).reverse();
  if (swims.length) {
    const per = metric() ? 100 : 91.44, unit = metric() ? "/100 m" : "/100 yd", lastSwim = swims[swims.length - 1];
    tiles.push(glanceTile("Swim pace", h`${dur(per / lastSwim.averageSpeed, "clock")}<small> ${unit}</small>`,
      lastSwim.averageSwolf ? `SWOLF ${num(lastSwim.averageSwolf)}, last swim` : "Last swim",
      spark(swims.map((a) => a.averageSpeed), "Swim pace, faster is higher", (v) => `${dur(per / v, "clock")} ${unit}`), has("fold-swim-pace")));
  }
  if (load.length) tiles.push(glanceTile("Weekly load", h`${num(ts.totalLoad7)}<small> last 7 days</small>`, h`4-week average <b>${num(ts.totalChronic)}</b>`,
    spark(load.map((w) => w.v), "Training load per week", (v) => num(v)), has("fold-load")));
  const fa = DATA.fitnessAge;
  if (fa && nz(fa.fitnessAge)) {
    const gap = fa.chronologicalAge - fa.fitnessAge;
    tiles.push(glanceTile("Fitness age", h`${num(fa.fitnessAge, 1)}<small> years</small>`,
      Math.abs(gap) >= 0.1 ? `${num(Math.abs(gap), 1)} years ${gap > 0 ? "younger" : "older"} than your actual age of ${num(fa.chronologicalAge)}` : `Same as your actual age of ${num(fa.chronologicalAge)}`, "", has("fold-fitness-age")));
  }
  const rhr = t.days.map((d) => d.rhr), hrv = t.days.map((d) => d.hrv?.avg);
  if (last(rhr) !== null) tiles.push(glanceTile("Resting heart rate", h`${num(last(rhr))}<small> bpm</small>`, `Average ${num(avg(rhr))} bpm`,
    spark(rolling(rhr), "Resting heart rate, 7-day average", (v) => `${num(v)} bpm`), has("fold-rhr")));
  if (last(hrv) !== null) tiles.push(glanceTile("Overnight HRV", h`${num(last(hrv))}<small> ms</small>`, `Average ${num(avg(hrv))} ms`,
    spark(rolling(hrv), "Overnight HRV, 7-day average", (v) => `${num(v)} ms`), has("fold-hrv")));
  const wDays = weightDays(t), unit = metric() ? "kg" : "lb";
  if (wDays.length) {
    const w = wDays.map(weightVal), diff = w[w.length - 1] - w[0];
    tiles.push(glanceTile("Weight", h`${num(w[w.length - 1], 1)}<small> ${unit}</small>`,
      wDays.length > 1 ? `${diff > 0 ? "+" : ""}${num(diff, 1)} ${unit} since ${t.short(wDays[0].date)}` : "",
      spark(w, "Weight", (v) => `${num(v, 1)} ${unit}`), has("fold-weight")));
  }
  return tiles;
}

export function renderTrends(view) {
  const chips = section(view, h`${[[30, "30 days"], [90, "90 days"], [180, "6 months"], [365, "1 year"]].map(([v, t]) =>
    h`<button class="chip ${state.range === v ? "active" : ""}" data-range="${v}">${t}</button>`)}`, "chips");
  chips.querySelectorAll(".chip").forEach((b) => b.onclick = () => { state.range = +b.dataset.range; render(); });

  const days = DATA.days.slice(-state.range);
  const from = days[0].date;
  const short = (s) => fmtDay(s, { day: "numeric", month: "short" });
  const t = { days, from, short, labels: days.map((d) => short(d.date)), tipLabels: days.map((d) => fmtDay(d.date)), c1: css("--s1"), c2: css("--s2") };
  const ts = trainingStatus(), vo = { ...vo2Series(from), eff: effSeries(from), short }, load = weeklyLoadData(t);
  if (!folds.seeded) { folds.seeded = true; folds.open.add("fold-load"); } // first visit: the first chart is open, the rest are closed
  const glance = section(view, h``, "card glance");

  // Sections of folding cards. A section with nothing to show (no weight, no swims...) drops its heading too.
  const group = (title, build) => {
    sectionTitle(view, title);
    const head = view.lastElementChild;
    const grid = section(view, h``, "grid2 fold-grid");
    build(grid);
    if (!grid.childElementCount) { head.remove(); grid.remove(); }
  };
  sectionTitle(view, "Training");
  statusDetail(view, ts);
  weeklyLoadChart(section(view, h``, "grid2 fold-grid"), t, load);
  group("Recovery", (g) => recoveryCharts(g, t));
  group("Fitness", (g) => { vo2Charts(g, vo); effChart(g, vo.eff, short); swimCharts(g, t); });
  group("Body", (g) => { weightChart(g, t); fitnessAgeCard(g); heartRateZonesCard(g); });

  const tiles = glanceTiles(view, t, ts, vo, load);
  setHtml(glance, h`<div class="card-head"><h2>At a glance</h2></div>${verdictHtml(ts)}${tiles.length ? h`<div class="tiles glance-tiles">${tiles}</div>` : ""}`);
  glance.querySelectorAll("[data-fold]").forEach((b) => { b.onclick = () => { openFold(b.dataset.fold); }; });
}
