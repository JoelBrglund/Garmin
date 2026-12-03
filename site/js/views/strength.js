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
import { gaugeHtml, h, meter, rows, statusBadge, tile } from "../html.js";
import { DATA, state } from "../state.js";
import { css, render, section, sectionTitle } from "../ui.js";
import { addDays, fmtDay, humanize, localToday, metric, mondayOf, num } from "../util.js";

// ----- UI -----

function hevyTitle(label) { return h`<div class="card-head"><h2>${label}</h2>${DATA.demo ? h`<span class="muted small">Demo data</span>` : ""}</div>`; }

export function gymCard(view, day) {
  const g = gymStatus(day);
  section(view, h`${hevyTitle("Gym status")}${statusBadge(g, true)}<p class="note">${g.reason}</p>`);
}

// Top of the tab: the status and why, this week in three numbers, then load against your average.
function gymHero(view, sums) {
  const g = gymStatus();
  const arrow = { up: "Improving", down: "Slipping", flat: "Steady" };
  const lifts = (g.lifts || []).map((c) => [c.name, h`${lift(c.cur)} <span class="muted small">estimated 1RM now, was ${lift(c.prev)}</span>`]);
  section(view, h`${hevyTitle("Gym status")}${statusBadge(g, true)}<p class="note">${g.reason}</p>
    <div class="str-week"><h3>This week</h3>
      <div class="str-stats">${[
        tile("Sessions", num(sums.n)),
        tile("Hard sets", num(sums.sets), "warm-ups excluded"),
        tile("Volume", volText(sums.vol), "weight × reps"),
      ]}</div></div>
    <div class="str-load">
      ${tile("Load, last 7 days", num(g.load7))}
      ${tile("4-week average", num(g.chronic), "per week")}
      <div class="str-ratio">${tile("Load ratio", g.ratio === null ? "–" : `${num(g.ratio, 2)}×`, "", g.ratio === null ? "" : gaugeHtml(g.ratio, 0.8, 1.5, 2, `Gym load ratio ${num(g.ratio, 2)} times your average, normal range 0.8 to 1.5`))}</div>
    </div>
    <details><summary>Strength signals</summary>
      ${g.signals.length ? rows(g.signals.map((s) => [s.label, h`<b>${arrow[s.verdict]}</b><br><span class="muted small">${s.detail}</span>`])) : h`<p class="empty">Not enough data yet.</p>`}
      ${lifts.length ? h`<h3 style="margin-top:12px">Main lifts</h3>${rows(lifts)}` : ""}
    </details>
    <details><summary>How this is calculated</summary>
      <p class="note">Gym load is the number of hard sets (warm-ups excluded) times ${HV.loadPerSet}. The ratio compares the last 7 days with your 4-week weekly average. Progress compares the best estimated one-rep max (1RM) on each lift over the last 4 weeks with the 4 weeks before. The estimate is weight × (1 + reps ÷ 30), from sets of ${HV.e1rmMaxReps} reps or fewer. Lifts count double and weekly hard sets count once.</p>
      <p class="note">Volume is weight × reps over all hard sets.</p>
      <p class="note">Gym status is judged separately from aerobic status. Your swimming can improve while your lifts don't, and the reverse.</p>
    </details>`, "card raised str-hero");
}

export function renderStrength(view) {
  const ev = strengthEvents();
  const mon = mondayOf(localToday());
  const week = ev.filter((e) => e.date >= mon && e.w), sums = week.reduce((s, e) => { const t = hevyStats(e.w); return { n: s.n + 1, sets: s.sets + t.sets, vol: s.vol + t.volume }; }, { n: 0, sets: 0, vol: 0 });
  gymHero(view, sums);

  // Muscle balance, last 28 days
  const cut = addDays(localToday(), -27), totals = {}, grp = { push: 0, pull: 0, legs: 0, core: 0 };
  DATA.hevy.workouts.filter((w) => hevyDate(w) >= cut).forEach((w) => {
    Object.entries(muscleSets(w)).forEach(([m, v]) => { totals[m] = (totals[m] || 0) + v; });
    Object.entries(groupSets(w)).forEach(([k, v]) => { grp[k] += v; });
  });
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]), mx = top.length ? top[0][1] : 1;
  const gtotal = GROUPS.reduce((t, [k]) => t + grp[k], 0);
  section(view, h`<div class="card-head"><h2>Muscle balance</h2><span class="muted small">Sets per week, last 4 weeks</span></div>
    ${gtotal ? h`<div class="str-groups">${GROUPS.map(([k, label, c]) => h`<div class="str-group" style="--g: var(${c})"><span class="str-swatch"></span><span class="str-gname">${label}</span><b class="str-gnum">${num(grp[k] / 4, 1)}</b></div>`)}</div>
      <div class="stack" aria-hidden="true">${GROUPS.filter(([k]) => grp[k] > 0).map(([k, , c]) => h`<span style="flex:${grp[k]} 1 0;background:var(${c})"></span>`)}</div>` : h`<p class="empty">No lifting in the last 4 weeks.</p>`}
    ${top.length ? h`<details><summary>Every muscle</summary>${top.map(([m, v]) => h`<div class="focus"><div class="focus-top"><span>${humanize(m)}</span><b>${num(v / 4, 1)}</b></div>${meter(v / mx, `var(${(GROUPS.find((g) => g[0] === MUSCLE_GROUP[m]) || GROUPS[0])[2]})`)}</div>`)}</details>` : ""}
    <p class="note">The main muscle of an exercise counts as a full set and helper muscles as half. A big gap between push and pull, or legs far behind, is worth a look.</p>`);

  // Progress per lift
  const hist = liftHistory().filter((l) => l.points.length >= 2).sort((a, b) => b.points.length - a.points.length).slice(0, 8);
  if (hist.length) {
    if (!hist.some((l) => l.key === state.lift)) state.lift = hist[0].key;
    const cur = hist.find((l) => l.key === state.lift);
    sectionTitle(view, "Lift progress");
    const chips = section(view, h`${hist.map((l) => h`<button class="chip ${l.key === state.lift ? "active" : ""}" data-lift="${l.key}" aria-pressed="${l.key === state.lift}">${l.name}</button>`)}`, "chips");
    chips.querySelectorAll(".chip").forEach((b) => b.onclick = () => { state.lift = b.dataset.lift; render(); });
    const best = Math.max(...cur.points.map((p) => p.e1rm));
    chartCard(view, `${cur.name}, estimated 1RM`, {
      type: "line", labels: cur.points.map((p) => fmtDay(p.date, { day: "numeric", month: "short" })), xName: "Session",
      tipLabels: cur.points.map((p) => `${fmtDay(p.date)}, best set ${lift(p.kg)} × ${p.reps}`),
      series: [{ name: "1RM", color: css("--s1"), values: cur.points.map((p) => (metric() ? p.e1rm : p.e1rm * 2.20462)) }],
      yFmt: (v) => `${num(v)} ${metric() ? "kg" : "lb"}`, headRight: h`<span class="muted small">Best ${lift(best)}</span>`, dots: cur.points.length < 40,
    }, "Estimated one-rep max (1RM) from your best set each session. A rising line means you are getting stronger.");
  }

  const prs = recentPRs();
  section(view, h`<h2>Recent personal records</h2>${prs.length ? rows(prs.map((p) => [p.name, h`<b>${lift(p.kg)} × ${p.reps}</b><br><span class="muted small">1RM ${lift(p.e1rm)}, ${fmtDay(p.date, { day: "numeric", month: "short" })}</span>`])) : h`<p class="empty">No new records yet.</p>`}`);

  // Lifting vs swimming and recovery
  const link = strengthSwimLink();
  const items = link.map((s) => {
    const unit = /^Swim/.test(s.label) ? "swims" : "days";
    return s.ok
      ? [s.label, h`<b>${s.fmt(s.ma)} vs ${s.fmt(s.mb)}</b><br><span class="muted small">${s.ma === s.mb ? "Same" : `${Math.abs(((s.ma - s.mb) / s.mb) * 100).toFixed(1)}% ${(s.ma > s.mb) === !s.lowerBetter ? "better" : "worse"}`} (${s.a.length} vs ${s.b.length} ${unit})</span>`]
      : [s.label, h`<span class="muted small">Needs more data: ${s.a.length} vs ${s.b.length} ${unit}, ${HV.pairMinN} or more in each</span>`];
  });
  section(view, h`<h2>Recovery after lifting</h2>${rows(items)}
    <p class="note">Each row compares the day after lifting with the day after other days. The first value is after lifting.</p>`);
}
