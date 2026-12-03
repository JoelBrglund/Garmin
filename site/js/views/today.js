// The Today tab: readiness hero, recovery tiles, workouts, training status and the 14-day charts.

import { readiness, trainingStatus } from "../analysis.js";
import { chartCard } from "../charts.js";
import { HV } from "../config.js";
import { freshness } from "../hevy.js";
import { bandColor, h, meter, raw, ringColor, ringHtml, rows, status, statusBadge, tile } from "../html.js";
import { iconTile, SCHEDULE_TYPE } from "../icons.js";
import { buildSchedule, schedState, sessionTitle } from "../schedule.js";
import { planLine, readinessAction } from "../today-copy.js";
import { byDate, DATA, state } from "../state.js";
import { css, dayPicker, render, section, sectionTitle } from "../ui.js";
import {
  actDate,
  actTime,
  addDays,
  baseline,
  dur,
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

const PART_SHORT = { hrv: "HRV", sleep: "Sleep score", rhr: "Resting HR", load: "Load ratio" };

function readinessCard(view, day) {
  const r = readiness(day);
  const bars = r.parts.map((p) => h`<div class="focus"><div class="focus-top"><span>${p.label}</span><span><b>${p.score}</b> <small class="muted">${p.detail}</small></span></div>${meter(p.score / 100, bandColor(p.score))}</div>`);
  const parts = r.parts.map((p) => h`<div class="rp"><b>${p.value.n}${p.value.unit ? h`<small>${p.value.unit}</small>` : ""}</b><span class="rp-l"><i class="rp-dot" style="background:${bandColor(p.score)}"></i>${PART_SHORT[p.key] || p.label}</span></div>`);
  const card = section(view, h`<div class="ready" style="--ring-c: ${ringColor(r.score)}">${ringHtml(r.score)}<div class="ready-text"><h2 class="ready-kicker">Readiness</h2>${statusBadge(r, true)}${r.score === null ? "" : h`<span class="ready-action">${readinessAction(r.score)}</span>`}<p class="note">${r.reason}</p></div></div>
    ${parts.length ? h`<div class="rparts" role="group" aria-label="What goes into readiness">${parts}</div>` : ""}
    <details><summary>Show details</summary>
      ${bars}
      ${DATA.hevy ? h`<h3 style="margin-top:12px">Muscle freshness</h3>${rows(freshness(day).map((f) => [f.label, h`<span class="status ${f.fresh ? "good" : "warning"}">${f.fresh ? "Fresh" : "Recovering"}</span> <span class="muted small">${f.text}</span>`]))}` : ""}
      <h3 style="margin-top:12px">How this is calculated</h3>
      <p class="note">The score runs from 0 to 100 and estimates how ready you are to train hard today. It combines HRV (30%), sleep (25%), resting heart rate (15%) and how much recent training is still weighing on you (30%). Training load fades with a half-life of about a day and a half, and is compared with your normal daily load. The load ratio on the card is that comparison: 1.0× means your recent load matches your usual, above 1.2× is heavier.</p>
      ${DATA.hevy ? h`<p class="note">Lifting counts as gym load from Hevy (hard sets × ${HV.loadPerSet}). Muscle freshness shows which muscle groups had a hard session in the last ${HV.freshDays} days.</p>` : ""}
    </details>`);
  const fg = card.querySelector(".ring-fg"); // fill the ring on the next frame so it animates
  if (fg) requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = fg.dataset.offset; }));
}

// Today's plan from the Schedule planner, as one tappable card that opens the Schedule tab.
function planCard(view, day) {
  if (day !== localToday()) return;
  const plan = buildSchedule({ state: schedState(), today: day });
  const today = plan.days.find((d) => d.i === 0);
  if (!today) return;
  const items = today.items.filter((it) => !it.skipped);
  const need = items.filter((it) => !it.optional);
  const line = planLine(plan.rd.score, {
    required: need.length, remaining: need.filter((it) => !it.done).length,
    hasHard: need.some((it) => !it.done && (it.hard || it.role === "quality" || it.kind.startsWith("lift"))),
  });
  const rowsHtml = items.map((it) => {
    const mins = (it.done && it.done.minutes) || it.minutes;
    return h`<span class="plan-row ${it.done ? "done" : ""}">${raw(iconTile(SCHEDULE_TYPE[it.kind]))}<span class="plan-name">${sessionTitle(it)}${it.optional ? h` <span class="plan-tag">Optional</span>` : ""}</span><span class="plan-meta">${mins ? `${mins} min` : ""}${it.done ? h` <span class="plan-done">Done</span>` : ""}</span></span>`;
  });
  const card = section(view, h`<button class="plan-btn" aria-label="Today's plan. Open the schedule.">
    <span class="plan-head"><span class="plan-title">Today's plan</span><span class="plan-go" aria-hidden="true">Open schedule</span></span>
    ${rowsHtml}${line ? h`<span class="plan-line">${line}</span>` : ""}</button>`, "card plan-card");
  card.querySelector(".plan-btn").addEventListener("click", () => { state.tab = "schedule"; render(); });
}

// Small card for the Today tab.
function statusCard(view, day) {
  const ts = trainingStatus(day);
  section(view, h`<div class="card-head"><h2>Aerobic status</h2><span class="muted small">All cardio</span></div>
    ${statusBadge(ts, true)}<p class="note">${ts.reason}</p>`);
}

export function renderToday(view) {
  const dates = DATA.days.filter(hasDayData).map((d) => d.date);
  dayPicker(view, dates, state.day, (d) => { state.day = d; render(); });
  const d = byDate.get(state.day) || {};
  const sl = d.sleep, hrv = d.hrv;

  readinessCard(view, state.day);
  planCard(view, state.day);

  // Recovery: how well the body bounced back overnight
  sectionTitle(view, "Recovery");
  section(view, h`${[
    tile("Overnight HRV", hrv && nz(hrv.avg) ? h`${num(hrv.avg)}<small> ms</small>` : "–",
      hrv ? h`${status(hrv.status)}${nz(hrv.weekly) ? h`<br>7-day average ${num(hrv.weekly)} ms` : ""}${hrv.low ? h`<br>Normal range ${num(hrv.low)}–${num(hrv.high)} ms` : ""}` : "No reading"),
    tile("Resting heart rate", nz(d.rhr) ? h`${num(d.rhr)}<small> bpm</small>` : "–", vsBaseline(d.rhr, baseline((x) => x.rhr, state.day), "bpm")),
    tile("Sleep", sl ? dur(sl.total) : "–",
      sl ? h`${status(sl.quality)}${nz(sl.score) ? h`<br>Score ${num(sl.score)}` : ""}${sl.needMinutes ? h`<br>Need ${dur(sl.needMinutes * 60)}` : ""}` : "No sleep recorded"),
    tile("Breathing overnight", sl && nz(sl.respAvg) ? h`${num(sl.respAvg)}<small> brpm</small>` : "–",
      sl && nz(sl.respAvg) ? vsBaseline(sl.respAvg, baseline((x) => x.sleep?.respAvg, state.day), "brpm") : ""),
  ]}`, "tiles");

  // Workouts
  const acts = DATA.activities.filter((a) => actDate(a) === state.day);
  const latest = DATA.activities.find((a) => actDate(a) < state.day);
  sectionTitle(view, acts.length ? "Workouts" : "Rest day");
  section(view, acts.length ? actList(acts)
    : h`<p class="empty">No workouts logged.</p>${latest ? h`<h3 style="margin-top:6px">Latest workout</h3>${actList([latest])}` : ""}`);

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
  section(view, h`${[
    tile("This week", h`${num(thisWk.n)}<small> workouts</small>`, h`${dur(thisWk.t)}<br>Training load ${num(thisWk.load)}`),
    tile("Last week", h`${num(lastWk.n)}<small> workouts</small>`, h`${dur(lastWk.t)}<br>Training load ${num(lastWk.load)}`),
  ]}`, "tiles");

  // Trends
  sectionTitle(view, "Trends");
  const last14 = DATA.days.filter((x) => x.date <= state.day).slice(-14);
  const labels = last14.map((x) => fmtDay(x.date, { day: "numeric", month: "short" }));
  const tipLabels = last14.map((x) => fmtDay(x.date));
  const grid = section(view, h``, "grid2");
  chartCard(grid, "HRV, last 14 nights", {
    type: "line", labels, tipLabels, noTable: true, height: 150,
    series: [{ name: "HRV", color: css("--s1"), values: last14.map((x) => x.hrv?.avg) }],
    band: { lo: last14.map((x) => x.hrv?.low), hi: last14.map((x) => x.hrv?.high) }, yFmt: (v) => `${num(v)} ms`,
  }, "The shaded band is your normal range. Below it usually means you need more recovery.");
  chartCard(grid, "Resting heart rate, last 14 days", {
    type: "line", labels, tipLabels, noTable: true, height: 150,
    series: [{ name: "Resting HR", color: css("--s1"), values: last14.map((x) => x.rhr) }], yFmt: (v) => `${num(v)} bpm`,
  }, "A few beats above normal can mean fatigue, stress or illness.");
}
