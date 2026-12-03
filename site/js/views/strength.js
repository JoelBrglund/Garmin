// The Strength tab (only shown when Hevy data exists) and the gym status card used on Today.

import { chartCard } from "../charts.js";
import { GROUPS, HV, MUSCLE_GROUP } from "../config.js";
import {
  groupSets,
  gymStatus,
  hevyDate,
  hevyStats,
  lift,
  liftHistory,
  muscleSets,
  recentPRs,
  strengthEvents,
  strengthSwimLink,
  volText
} from "../hevy.js";
import { gaugeHtml, meter, rows, stackBar, statusBadge, tile } from "../html.js";
import { DATA, state } from "../state.js";
import { css, render, section } from "../ui.js";
import { addDays, esc, fmtDay, humanize, localToday, metric, mondayOf, num } from "../util.js";

// ----- UI -----

function hevyTitle(label) { return `<div class="card-head"><h2>${label}</h2>${DATA.demo ? `<span class="muted small">Demo data</span>` : ""}</div>`; }

export function gymCard(view, day) {
  const g = gymStatus(day);
  section(view, `${hevyTitle("Gym status")}${statusBadge(g, true)}<p class="note">${esc(g.reason)}</p>`);
}

function gymDetail(view) {
  const g = gymStatus();
  const arrow = { up: "Improving ↑", down: "Slipping ↓", flat: "Steady →" };
  const lifts = (g.lifts || []).map((c) => [c.name, `${lift(c.cur)} <span class="muted small">1RM now vs ${lift(c.prev)}</span>`]);
  section(view, `${hevyTitle("Gym status")}${statusBadge(g, true)}<p class="note">${esc(g.reason)}</p>
    <div class="tiles" style="margin-top:12px">
      ${tile("This week's load", num(g.load7), "last 7 days")}
      ${tile("4-week average", num(g.chronic), "per week")}
      <div style="grid-column:1/-1">${tile("Load ratio", g.ratio === null ? "–" : `${num(g.ratio, 2)}×`, "", g.ratio === null ? "" : gaugeHtml(g.ratio, 0.8, 1.5, 2, `Gym load ratio ${num(g.ratio, 2)} times your average, normal range 0.8 to 1.5`))}</div>
    </div>
    <details><summary>Show strength signals</summary>
      ${g.signals.length ? rows(g.signals.map((s) => [s.label, `${arrow[s.verdict]}<br><span class="muted small">${esc(s.detail)}</span>`])) : `<p class="empty">Not enough data yet.</p>`}
      ${lifts.length ? `<h3 style="margin-top:12px">Main lifts</h3>${rows(lifts)}` : ""}
    </details>
    <details><summary>How this is calculated</summary>
      <p class="note">Gym load is hard sets (warm-ups excluded) × ${HV.loadPerSet}. The ratio compares the last 7 days with your 4-week weekly average. Progress compares the best 1-rep max (weight × (1 + reps ÷ 30), sets of ${HV.e1rmMaxReps} reps or fewer) on each lift over the last 4 weeks with the 4 before; lifts count double and weekly hard sets count once.</p>
      <p class="note">It is judged separately from aerobic status: your swimming can improve while your lifts don't, and the reverse.</p>
    </details>`);
}

export function renderStrength(view) {
  gymDetail(view);
  const ev = strengthEvents();
  const mon = mondayOf(localToday());
  const week = ev.filter((e) => e.date >= mon && e.w), sums = week.reduce((s, e) => { const t = hevyStats(e.w); return { n: s.n + 1, sets: s.sets + t.sets, vol: s.vol + t.volume }; }, { n: 0, sets: 0, vol: 0 });
  section(view, [
    tile("This week", `${num(sums.n)}<small> sessions</small>`, `${num(sums.sets)} hard sets`),
    tile("Volume this week", volText(sums.vol), "weight × reps, warm-ups excluded"),
  ].join(""), "tiles");

  // Muscle balance, last 28 days
  const cut = addDays(localToday(), -27), totals = {}, grp = { push: 0, pull: 0, legs: 0, core: 0 };
  DATA.hevy.workouts.filter((w) => hevyDate(w) >= cut).forEach((w) => {
    Object.entries(muscleSets(w)).forEach(([m, v]) => { totals[m] = (totals[m] || 0) + v; });
    Object.entries(groupSets(w)).forEach(([k, v]) => { grp[k] += v; });
  });
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]), mx = top.length ? top[0][1] : 1;
  const bal = section(view, `<div class="card-head"><h2>Muscle balance</h2><span class="muted small">last 4 weeks · sets per week</span></div>
    ${stackBar(GROUPS.map(([k, label, c]) => ({ label, value: grp[k], color: css(c), text: `${num(grp[k] / 4, 1)}/wk` })))}
    ${top.length ? top.map(([m, v]) => `<div class="focus"><div class="focus-top"><span>${esc(humanize(m))}</span><b>${num(v / 4, 1)}</b></div>${meter(v / mx, `var(${(GROUPS.find((g) => g[0] === MUSCLE_GROUP[m]) || GROUPS[0])[2]})`)}</div>`).join("") : `<p class="empty">No lifting in the last 4 weeks.</p>`}
    <p class="note">Main muscle counts as a full set, helper muscles as half. A big gap between push and pull, or legs far behind, is worth a look.</p>`);

  // Progress per lift
  const hist = liftHistory().filter((l) => l.points.length >= 2).sort((a, b) => b.points.length - a.points.length).slice(0, 8);
  if (hist.length) {
    if (!hist.some((l) => l.key === state.lift)) state.lift = hist[0].key;
    const cur = hist.find((l) => l.key === state.lift);
    const chips = section(view, hist.map((l) => `<button class="chip ${l.key === state.lift ? "active" : ""}" data-lift="${esc(l.key)}">${esc(l.name)}</button>`).join(""), "chips");
    chips.querySelectorAll(".chip").forEach((b) => b.onclick = () => { state.lift = b.dataset.lift; render(); });
    const best = Math.max(...cur.points.map((p) => p.e1rm));
    chartCard(view, `${cur.name} · 1RM`, {
      type: "line", labels: cur.points.map((p) => fmtDay(p.date, { day: "numeric", month: "short" })), xName: "Session",
      tipLabels: cur.points.map((p) => `${fmtDay(p.date)} · best set ${lift(p.kg)} × ${p.reps}`),
      series: [{ name: "1RM", color: css("--s1"), values: cur.points.map((p) => (metric() ? p.e1rm : p.e1rm * 2.20462)) }],
      yFmt: (v) => `${num(v)} ${metric() ? "kg" : "lb"}`, headRight: `<span class="muted small">best ${lift(best)}</span>`, dots: cur.points.length < 40,
    }, "One-rep max (1RM) from your best set each session. Going up = getting stronger.");
  }

  const prs = recentPRs();
  section(view, `<h2>Recent personal records</h2>${prs.length ? rows(prs.map((p) => [p.name, `${lift(p.kg)} × ${p.reps} <span class="muted small">1RM ${lift(p.e1rm)} · ${esc(fmtDay(p.date))}</span>`])) : `<p class="empty">No new records yet.</p>`}`);

  // Lifting vs swimming and recovery
  const link = strengthSwimLink();
  const items = link.map((s) => s.ok
    ? [s.label, `${s.fmt(s.ma)} vs ${s.fmt(s.mb)} <span class="muted small">${s.ma === s.mb ? "same" : `${Math.abs(((s.ma - s.mb) / s.mb) * 100).toFixed(1)}% ${(s.ma > s.mb) === !s.lowerBetter ? "better" : "worse"}`} · ${s.a.length} vs ${s.b.length}</span>`]
    : [s.label, `<span class="muted small">needs more data: ${s.a.length} vs ${s.b.length}, need ${HV.pairMinN}+ in each</span>`]);
  section(view, `<h2>Lifting, recovery and swimming</h2>${rows(items)}
    <p class="note">Compares the day after lifting with the day after other days.</p>`);
}
