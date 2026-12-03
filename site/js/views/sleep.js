// The Sleep tab: last night's duration and score first, then the stage breakdown, the night's details and the 30-night trend.

import { chartCard } from "../charts.js";
import { h, meter, rows, status } from "../html.js";
import { sleepNote } from "../today-copy.js";
import { byDate, DATA, state } from "../state.js";
import { css, dayPicker, render, section, sectionTitle } from "../ui.js";
import { clockLocal, dur, fmtDay, humanize, num, nz, relDay } from "../util.js";

// 27960 s -> 7<small>h</small> 46<small>m</small>, for the big numeral.
function bigDuration(sec) {
  if (!nz(sec)) return "–";
  const mins = Math.floor(Math.round(sec) / 60), hh = Math.floor(mins / 60), mm = mins % 60;
  return hh ? h`${hh}<small>h</small> ${String(mm).padStart(2, "0")}<small>m</small>` : h`${mm}<small>m</small>`;
}

export function renderSleep(view) {
  const nights = DATA.days.filter((d) => d.sleep).map((d) => d.date);
  if (!state.night) { section(view, h`<p class="empty">No sleep data yet.</p>`); return; }
  dayPicker(view, nights, state.night, (d) => { state.night = d; render(); }, (s) => {
    const r = relDay(s); return r === "Today" ? "Last night" : r === "Yesterday" ? "Night before last" : `Night to ${r}`;
  });
  const d = byDate.get(state.night), s = d.sleep, hrv = d.hrv;
  const c = ["--s1", "--s2", "--s3", "--s4"].map(css);
  const inBed = (s.total || 0) + (s.awake || 0);
  const stages = [
    { label: "Deep", value: s.deep, color: "var(--s1)" }, { label: "Light", value: s.light, color: "var(--s2)" },
    { label: "REM", value: s.rem, color: "var(--s3)" }, { label: "Awake", value: s.awake, color: "var(--s4)" },
  ];
  const pct = (v) => (inBed ? Math.round(((v || 0) / inBed) * 100) : 0);
  const need = s.needMinutes ? s.needMinutes * 60 : 0;
  const note = sleepNote(s.feedback, s.insight);

  section(view, h`<div class="sl-top"><div class="sl-main"><div class="label">Time asleep</div><div class="sl-dur">${bigDuration(s.total)}</div></div>
      <div class="sl-score"><div class="label">Sleep score</div><div class="sl-num">${nz(s.score) ? num(s.score) : "–"}<small>/100</small></div>${status(s.quality)}</div></div>
      ${need && s.total ? h`<div class="sl-need">${meter(Math.min(1, s.total / need), "var(--text)")}<div class="sl-need-text"><span>Need ${dur(need)}</span><span>${Math.round((s.total / need) * 100)}% of need</span></div></div>` : ""}
      ${note ? h`<p class="note">${note}</p>` : ""}`, "card hero-sleep raised");

  if (inBed) {
    sectionTitle(view, "Stages");
    section(view, h`<div class="stages">${stages.map((p) => h`<div class="stg"><span class="stg-n"><i style="background:${p.color}"></i>${p.label}</span><span class="stg-v">${dur(p.value)} <small>${pct(p.value)}%</small></span><span class="stg-bar" aria-hidden="true"><span style="width:${pct(p.value)}%;background:${p.color}"></span></span></div>`)}</div>
      <p class="note">Percentages are shares of the time in bed (${dur(inBed)}).</p>`);
  }

  sectionTitle(view, "Details");
  const grid = section(view, h``, "grid2");
  section(grid, h`<h2>The night</h2>${rows([
    ["Fell asleep", clockLocal(s.start)], ["Woke up", clockLocal(s.end)],
    ["Time asleep", dur(s.total)], ["Awake time", dur(s.awake)], ["Times awake", nz(s.awakeCount) ? num(s.awakeCount) : null],
    ["Nap", s.nap ? dur(s.nap) : null],
  ])}`);
  section(grid, h`<h2>Body overnight</h2>${rows([
    ["Average heart rate", s.avgHR ? `${num(s.avgHR)} bpm` : null],
    ["Breathing", s.respAvg ? h`${num(s.respAvg)} brpm <span class="muted">range ${num(s.respMin)}–${num(s.respMax)}</span>` : null],
    ["Overnight HRV", hrv && hrv.avg ? h`${num(hrv.avg)} ms ${status(hrv.status)}` : null],
    ["Highest 5-minute HRV", hrv && hrv.high5 ? `${num(hrv.high5)} ms` : null],
    ["Normal HRV range", hrv && hrv.low ? `${num(hrv.low)}–${num(hrv.high)} ms` : null],
  ])}`);
  const FACT = { totalDuration: "Duration", deepPercentage: "Deep sleep", lightPercentage: "Light sleep", remPercentage: "REM sleep",
    awakeCount: "Awakenings", restlessness: "Restlessness", stress: "Stress" };
  const facts = Object.entries(s.factors || {});
  if (facts.length) section(grid, h`<h2>What makes up the score</h2>${rows(facts.map(([k, f]) => [FACT[k] || humanize(k), h`${nz(f.value) ? num(f.value) + "% " : ""}${status(f.quality)}`]))}`);

  sectionTitle(view, "Trend");
  const last = DATA.days.filter((x) => x.sleep && x.date <= state.night).slice(-30);
  const labels = last.map((x) => fmtDay(x.date, { day: "numeric", month: "short" }));
  const hours = (v) => (v || 0) / 3600;
  chartCard(view, "Sleep score, last 30 nights", {
    type: "line", labels, tipLabels: last.map((x) => fmtDay(x.date)),
    series: [{ name: "Score", color: css("--s1"), values: last.map((x) => x.sleep.score) }], yMax: 100,
  });
  chartCard(view, "Sleep stages, last 30 nights", {
    type: "stack", labels, tipLabels: last.map((x) => fmtDay(x.date)),
    series: [
      { name: "Deep", color: c[0], values: last.map((x) => hours(x.sleep.deep)) }, { name: "Light", color: c[1], values: last.map((x) => hours(x.sleep.light)) },
      { name: "REM", color: c[2], values: last.map((x) => hours(x.sleep.rem)) }, { name: "Awake", color: c[3], values: last.map((x) => hours(x.sleep.awake)) },
    ],
    yFmt: (v) => dur(v * 3600), axisFmt: (v) => `${v}h`,
  });
}
