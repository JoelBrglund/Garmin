// The Today tab: readiness hero, recovery tiles, workouts, training status and the 14-day charts.

import { readiness, trainingStatus } from "../analysis.js";
import { chartCard } from "../charts.js";
import { HV } from "../config.js";
import { freshness } from "../hevy.js";
import { bandColor, meter, ringHtml, rows, status, statusBadge, tile } from "../html.js";
import { byDate, DATA, state } from "../state.js";
import { css, dayPicker, render, section, sectionTitle } from "../ui.js";
import {
  actDate,
  actTime,
  addDays,
  baseline,
  dur,
  esc,
  fmtDay,
  hasDayData,
  localToday,
  mondayOf,
  num,
  nz,
  vsBaseline
} from "../util.js";
import { actList } from "./activities.js";
import { gymCard } from "./strength.js";

function readinessCard(view, day) {
  const r = readiness(day);
  const bars = r.parts.map((p) => `<div class="focus"><div class="focus-top"><span>${esc(p.label)}</span><span><b>${p.score}</b> <small class="muted">${esc(p.detail)}</small></span></div>${meter(p.score / 100, bandColor(p.score))}</div>`).join("");
  const card = section(view, `<div class="card-head"><h2>Readiness</h2></div>
    <div class="ready">${ringHtml(r.score)}<div class="ready-text">${statusBadge(r, true)}<p class="note">${esc(r.reason)}</p></div></div>
    <details><summary>Show details</summary>
      ${bars}
      ${DATA.hevy ? `<h3 style="margin-top:12px">Muscle freshness</h3>${rows(freshness(day).map((f) => [f.label, `<span class="status ${f.fresh ? "good" : "warning"}">${f.fresh ? "Fresh" : "Recovering"}</span> <span class="muted small">${f.text}</span>`]))}` : ""}
      <h3 style="margin-top:12px">How this is calculated</h3>
      <p class="note">A 0–100 score for how ready you are to train hard today, from four things: HRV (30%), sleep (25%), resting heart rate (15%) and how much recent training is still weighing on you (30%). Training load fades with a half-life of about a day and a half and is compared with your normal daily load.</p>
      ${DATA.hevy ? `<p class="note">Lifting counts as gym load from Hevy (hard sets × ${HV.loadPerSet}). Muscle freshness shows which muscle groups had a hard session in the last ${HV.freshDays} days.</p>` : ""}
    </details>`);
  const fg = card.querySelector(".ring-fg"); // fill the ring on the next frame so it animates
  if (fg) requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = fg.dataset.offset; }));
}

// Small card for the Today tab.
function statusCard(view, day) {
  const ts = trainingStatus(day);
  section(view, `<div class="card-head"><h2>Aerobic status</h2><span class="muted small">All cardio</span></div>
    ${statusBadge(ts, true)}<p class="note">${esc(ts.reason)}</p>`);
}

export function renderToday(view) {
  const dates = DATA.days.filter(hasDayData).map((d) => d.date);
  dayPicker(view, dates, state.day, (d) => { state.day = d; render(); });
  const d = byDate.get(state.day) || {};
  const sl = d.sleep, hrv = d.hrv;

  readinessCard(view, state.day);

  // Recovery: how well the body bounced back overnight
  sectionTitle(view, "Recovery");
  section(view, [
    tile("HRV (overnight)", hrv && nz(hrv.avg) ? `${num(hrv.avg)}<small> ms</small>` : "–",
      hrv ? `${status(hrv.status)}${nz(hrv.weekly) ? `<br>7-day avg ${num(hrv.weekly)} ms` : ""}${hrv.low ? ` · normal ${num(hrv.low)}–${num(hrv.high)}` : ""}` : "No reading"),
    tile("Resting heart rate", nz(d.rhr) ? `${num(d.rhr)}<small> bpm</small>` : "–", vsBaseline(d.rhr, baseline((x) => x.rhr, state.day), "bpm")),
    tile("Sleep", sl ? dur(sl.total) : "–",
      sl ? `${nz(sl.score) ? "Score " + num(sl.score) + " · " : ""}${status(sl.quality)}${sl.needMinutes ? `<br>Need ${dur(sl.needMinutes * 60)}` : ""}` : "No sleep recorded"),
    tile("Overnight breathing", sl && nz(sl.respAvg) ? `${num(sl.respAvg)}<small> brpm</small>` : "–",
      sl && nz(sl.respAvg) ? vsBaseline(sl.respAvg, baseline((x) => x.sleep?.respAvg, state.day), "brpm") : ""),
  ].join(""), "tiles");

  // Workouts
  const acts = DATA.activities.filter((a) => actDate(a) === state.day);
  const latest = DATA.activities.find((a) => actDate(a) < state.day);
  sectionTitle(view, acts.length ? "Workouts" : "Rest day");
  section(view, acts.length ? actList(acts)
    : `<p class="empty">No workouts this day.</p>${latest ? `<h3 style="margin-top:6px">Latest workout</h3>${actList([latest])}` : ""}`);

  // Training: status and this week vs last week
  sectionTitle(view, "Training");
  statusCard(view, state.day);
  if (DATA.hevy) gymCard(view, state.day);
  const wk = (from, to) => {
    const list = DATA.activities.filter((a) => actDate(a) >= from && actDate(a) < to);
    return { n: list.length, t: list.reduce((x, a) => x + actTime(a), 0), load: list.reduce((x, a) => x + (a.activityTrainingLoad || 0), 0) };
  };
  const mon = mondayOf(localToday());
  const thisWk = wk(mon, addDays(mon, 7)), lastWk = wk(addDays(mon, -7), mon);
  section(view, [
    tile("This week", `${num(thisWk.n)}<small> workouts</small>`, `${dur(thisWk.t)} · training load ${num(thisWk.load)}`),
    tile("Last week", `${num(lastWk.n)}<small> workouts</small>`, `${dur(lastWk.t)} · training load ${num(lastWk.load)}`),
  ].join(""), "tiles");

  // Trends
  sectionTitle(view, "Trends");
  const last14 = DATA.days.filter((x) => x.date <= state.day).slice(-14);
  const labels = last14.map((x) => fmtDay(x.date, { day: "numeric", month: "short" }));
  const tipLabels = last14.map((x) => fmtDay(x.date));
  const grid = section(view, "", "grid2");
  chartCard(grid, "HRV · last 14 nights", {
    type: "line", labels, tipLabels, noTable: true, height: 150,
    series: [{ name: "HRV", color: css("--s1"), values: last14.map((x) => x.hrv?.avg) }],
    band: { lo: last14.map((x) => x.hrv?.low), hi: last14.map((x) => x.hrv?.high) }, yFmt: (v) => `${num(v)} ms`,
  }, "Shaded area = your normal range. Below it usually means you need more recovery.");
  chartCard(grid, "Resting heart rate · last 14 days", {
    type: "line", labels, tipLabels, noTable: true, height: 150,
    series: [{ name: "Resting HR", color: css("--s1"), values: last14.map((x) => x.rhr) }], yFmt: (v) => `${num(v)} bpm`,
  }, "A few beats above normal can mean fatigue, stress or illness.");
}
