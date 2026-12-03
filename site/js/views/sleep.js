// The Sleep tab.

import { chartCard } from "../charts.js";
import { h, rows, stackBar, status } from "../html.js";
import { byDate, DATA, state } from "../state.js";
import { css, dayPicker, render, section } from "../ui.js";
import { clockLocal, dur, fmtDay, humanize, num, nz, relDay } from "../util.js";

export function renderSleep(view) {
  const nights = DATA.days.filter((d) => d.sleep).map((d) => d.date);
  if (!state.night) { section(view, h`<p class="empty">No sleep data yet.</p>`); return; }
  dayPicker(view, nights, state.night, (d) => { state.night = d; render(); }, (s) => {
    const r = relDay(s); return r === "Today" ? "Last night" : r === "Yesterday" ? "Night before last" : `Night to ${r}`;
  });
  const d = byDate.get(state.night), s = d.sleep, hrv = d.hrv;
  const c = ["--s1", "--s2", "--s3", "--s4"].map(css);
  const stages = [
    { label: "Deep", value: s.deep, color: c[0] }, { label: "Light", value: s.light, color: c[1] },
    { label: "REM", value: s.rem, color: c[2] }, { label: "Awake", value: s.awake, color: c[3] },
  ].map((p) => ({ ...p, text: `${dur(p.value)}${s.total ? ` · ${Math.round(((p.value || 0) / (s.total + (s.awake || 0))) * 100)}%` : ""}` }));

  section(view, h`<div class="hero"><h2 class="label muted">Sleep score</h2>
      <div class="value">${nz(s.score) ? num(s.score) : "–"}<small> / 100</small></div>
      <div>${status(s.quality)} · ${dur(s.total)} asleep${s.needMinutes ? h` <span class="muted">(need ${dur(s.needMinutes * 60)})</span>` : ""}</div></div>
      <h3 style="margin-top:14px">Sleep stages</h3>${stackBar(stages)}
      ${s.feedback ? h`<p class="note">${humanize(s.feedback)}${s.insight ? ". " + humanize(s.insight) : ""}.</p>` : ""}`);

  const grid = section(view, h``, "grid2");
  section(grid, h`<h2>Details</h2>${rows([
    ["Fell asleep", clockLocal(s.start)], ["Woke up", clockLocal(s.end)],
    ["Time asleep", dur(s.total)], ["Awake time", dur(s.awake)], ["Times awake", nz(s.awakeCount) ? num(s.awakeCount) : null],
    ["Avg heart rate", s.avgHR ? `${num(s.avgHR)} bpm` : null],
    ["Respiration", s.respAvg ? h`${num(s.respAvg)} brpm <span class="muted">(${num(s.respMin)}–${num(s.respMax)})</span>` : null],
    ["Overnight HRV", hrv && hrv.avg ? h`${num(hrv.avg)} ms ${status(hrv.status)}` : null],
    ["HRV 5-min high", hrv && hrv.high5 ? `${num(hrv.high5)} ms` : null],
    ["HRV normal range", hrv && hrv.low ? `${num(hrv.low)}–${num(hrv.high)} ms` : null],
    ["Nap", s.nap ? dur(s.nap) : null],
  ])}`);
  const FACT = { totalDuration: "Duration", deepPercentage: "Deep sleep", lightPercentage: "Light sleep", remPercentage: "REM sleep",
    awakeCount: "Awakenings", restlessness: "Restlessness", stress: "Stress" };
  const facts = Object.entries(s.factors || {});
  if (facts.length) section(grid, h`<h2>Score factors</h2>${rows(facts.map(([k, f]) => [FACT[k] || humanize(k), h`${nz(f.value) ? num(f.value) + "% " : ""}${status(f.quality)}`]))}`);

  const last = DATA.days.filter((x) => x.sleep && x.date <= state.night).slice(-30);
  const labels = last.map((x) => fmtDay(x.date, { day: "numeric", month: "short" }));
  const hours = (v) => (v || 0) / 3600;
  chartCard(view, "Last 30 nights", {
    type: "stack", labels, tipLabels: last.map((x) => fmtDay(x.date)),
    series: [
      { name: "Deep", color: c[0], values: last.map((x) => hours(x.sleep.deep)) }, { name: "Light", color: c[1], values: last.map((x) => hours(x.sleep.light)) },
      { name: "REM", color: c[2], values: last.map((x) => hours(x.sleep.rem)) }, { name: "Awake", color: c[3], values: last.map((x) => hours(x.sleep.awake)) },
    ],
    yFmt: (v) => dur(v * 3600), axisFmt: (v) => `${v}h`,
  });
  chartCard(view, "Sleep score", {
    type: "line", labels, tipLabels: last.map((x) => fmtDay(x.date)),
    series: [{ name: "Score", color: css("--s1"), values: last.map((x) => x.sleep.score) }], yMax: 100,
  });
}
