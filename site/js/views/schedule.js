// The Schedule tab: plan summary, the week strip, goal selector, one section per day with its session rows, the add/move sheets and the "Last 7 days" list.

import { calendarCard } from "../../calendar-sync.js";
import { SCH } from "../config.js";
import { addSession, moveSession, removeSession, schedSave } from "../schedule-actions.js";
import {
  baseKinds,
  buildSchedule,
  climbLengths,
  climbMinutes,
  schedState,
  scheduleAdherence,
  sessionTitle,
  suggestGoal,
  zoneText
} from "../schedule.js";
import { h, raw, setHtml, tile } from "../html.js";
import { activityIcon, icon, SCHEDULE_TYPE } from "../icons.js";
import { $, render, section } from "../ui.js";
import { dayDate, dur, fmtDay, localToday, num } from "../util.js";


// The solid badge of a plan session kind (the same set as the Activities list; the bike is the indoor one).
const kindIcon = (k) => raw(activityIcon(SCHEDULE_TYPE[k]));
const PLUS = raw('<svg class="glyph-s" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>');
const DOTS = raw('<svg class="glyph-dots" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="19" cy="12" r="2.1"/></svg>');
const weekday = (date) => fmtDay(date, { weekday: "short" });
const dayNumber = (date) => fmtDay(date, { day: "numeric" });

// Add any session to a day. Bike and run ask how long.
function openAddSheet(date, pickKind) {
  const st = schedState(), cur = baseKinds(date, st);
  $("#sheet-title").textContent = pickKind ? `${SCH.kinds[pickKind].label}: how long?` : `Add a session on ${fmtDay(date)}`;
  const finish = (kind, minutes) => { addSession(date, kind, minutes); $("#sheet").hidden = true; render(); };
  if (pickKind) {
    setHtml($("#sheet-body"), h`${[30, 45, 60, 90].map((m) => h`<button class="move-day" data-min="${m}"><b>${m} min</b></button>`)}`);
    $("#sheet-body").querySelectorAll("[data-min]").forEach((b) => b.addEventListener("click", () => finish(pickKind, +b.dataset.min)));
  } else {
    setHtml($("#sheet-body"), h`${Object.entries(SCH.kinds).map(([k, v]) => {
      const mins = k === "bike" || k === "run" ? "choose a length" : `${SCH.minutes[k]} min`;
      return h`<button class="move-day add-kind" style="--c: var(${v.color})" data-kind="${k}" ${cur.includes(k) ? "disabled" : ""}><b class="with-icon">${kindIcon(k)}<span>${v.label}</span></b><br><span class="muted small">${cur.includes(k) ? "Already planned this day" : mins}</span></button>`;
    })}`);
    $("#sheet-body").querySelectorAll(".add-kind").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.kind === "bike" || b.dataset.kind === "run") openAddSheet(date, b.dataset.kind); else finish(b.dataset.kind);
    }));
  }
  $("#sheet").hidden = false;
}

function openMoveSheet(date, kind) {
  const st = schedState(), plan = buildSchedule({ state: st });
  $("#sheet-title").textContent = `Move ${SCH.kinds[kind].label}`;
  setHtml($("#sheet-body"), h`<p class="note">Pick the day to move it to. The plan re-plans extra cardio around the new layout.</p>${plan.days.map((d) => {
    const cur = baseKinds(d.date, st), off = d.date === date || cur.includes(kind);
    const label = cur.length ? cur.map((k) => SCH.kinds[k].label).join(" + ") : "Free";
    return h`<button class="move-day" data-to="${d.date}" ${off ? "disabled" : ""}><b>${fmtDay(d.date)}${d.i === 0 ? " (today)" : ""}</b><br><span class="muted small">${d.date === date ? "Current day" : label}</span></button>`;
  })}`);
  $("#sheet-body").querySelectorAll(".move-day").forEach((b) => b.addEventListener("click", () => { moveSession(date, kind, b.dataset.to); $("#sheet").hidden = true; render(); }));
  $("#sheet").hidden = false;
}

// The climbing length picker: a native <select> (wheel picker on iPhone) that looks like the minutes text of the other rows.
const lenPicker = (id, minutes) => h`<span class="len-pick" style="--n: ${String(minutes).length + 3.3}"><select data-len-id="${id}" aria-label="Climbing length, ${minutes} minutes">${climbLengths().map((m) => h`<option value="${m}" ${m === minutes ? "selected" : ""}>${m} min</option>`)}</select></span>`;

// Save a new climbing length, re-plan (and sync the calendar) and put the focus back on the same control.
function setClimbLength(id, value) {
  const st = schedState();
  st.custom[id] = climbMinutes(value);
  schedSave(st);
  render();
  const el = [...document.querySelectorAll("select[data-len-id]")].find((x) => x.dataset.lenId === id);
  if (el) el.focus();
}

function schedAction(d) {
  const st = schedState();
  if (d.sch === "goal" || d.sch === "suggest") { st.goal = d.goal; st.improveSince = d.goal === "improve" ? localToday() : null; st.capSince = null; }
  else if (d.sch === "skip") { if (st.skip[d.id]) delete st.skip[d.id]; else st.skip[d.id] = true; }
  else if (d.sch === "done") { if (st.done[d.id]) delete st.done[d.id]; else st.done[d.id] = true; }
  else if (d.sch === "move") return openMoveSheet(d.date, d.kind);
  else if (d.sch === "add") return openAddSheet(d.date);
  else if (d.sch === "remove") { removeSession(d.date, d.kind); return render(); }
  else if (d.sch === "reset") { st.moves = {}; st.skip = {}; st.custom = {}; st.capSince = null; }
  else if (d.sch === "catchup") { st.moves[d.to] = [...baseKinds(d.to, st), d.kind]; st.skip[d.id] = true; }
  schedSave(st);
  render();
}

function sessionHtml(it, date) {
  const k = SCH.kinds[it.kind], title = sessionTitle(it);
  const chip = it.done ? h`<span class="chip-status">✓ Done</span>` : it.skipped ? h`<span class="chip-status">Skipped</span>` : it.optional ? h`<span class="chip-status">Optional</span>` : "";
  const mins = (it.done && it.done.minutes) || it.minutes;
  const menu = [];
  if (it.base) {
    menu.push(h`<button class="link-btn" data-sch="move" data-date="${date}" data-kind="${it.kind}">Move</button>`);
    menu.push(h`<button class="link-btn" data-sch="remove" data-date="${date}" data-kind="${it.kind}">Remove</button>`);
  } else menu.push(h`<button class="link-btn" data-sch="skip" data-id="${it.id}">${it.skipped ? "Undo skip" : "Skip"}</button>`);
  if (it.kind === "climb" && it.done) menu.unshift(h`<button class="link-btn" data-sch="done" data-id="${it.id}">Undo done</button>`);
  const quick = it.kind === "climb" && !it.done ? h`<button class="link-btn quick" data-sch="done" data-id="${it.id}"><span class="q-text">Mark done</span></button>` : "";
  return h`<div class="sess compact ${it.skipped ? "skipped" : ""} ${it.done ? "done" : ""}" style="--c: var(${k.color})">
    <div class="sess-top"><span class="sess-icon">${kindIcon(it.kind)}</span><b>${title}</b>${chip}${it.kind === "climb" ? lenPicker(it.id, climbMinutes(it.minutes)) : h`<span class="sess-dur">${mins ? mins + " min" : ""}</span>`}${quick}
      <button class="more-btn" data-sch="more" aria-label="More options for ${title}" aria-expanded="false">${DOTS}</button></div>
    <div class="sess-actions" hidden>${it.text ? h`<p class="sess-detail">${it.text}</p>` : ""}${menu}</div></div>`;
}

// The week at a glance: one column per day with today ringed, a badge per session and a bar for the day's cardio load.
// Each column jumps to its day below. It is the plan's shape; every detail is in the day sections.
function weekStrip(plan) {
  const live = (d) => d.items.filter((it) => !it.skipped);
  const loads = plan.days.map((d) => live(d).reduce((s, it) => s + (it.load || 0), 0)), top = Math.max(1, ...loads);
  return h`<div class="wk" role="group" aria-label="Week overview">${plan.days.map((d, i) => {
    const names = live(d).map(sessionTitle), load = loads[i];
    const label = `${fmtDay(d.date)}${d.i === 0 ? " (today)" : ""}: ${names.length ? names.join(", ") : "rest day"}${load ? `, cardio load ${load}` : ""}. Go to this day.`;
    return h`<button class="wk-day ${d.i === 0 ? "today" : ""}" data-jump="${d.date}" aria-label="${label}"${d.i === 0 ? raw(' aria-current="date"') : ""}>
      <span class="wk-name" aria-hidden="true">${weekday(d.date)}</span><span class="wk-num" aria-hidden="true">${dayNumber(d.date)}</span>
      <span class="wk-badges" aria-hidden="true">${d.items.length ? d.items.map((it) => h`<span class="wk-b ${it.done ? "done" : ""} ${it.skipped ? "skipped" : ""}">${kindIcon(it.kind)}</span>`) : h`<span class="wk-rest">Rest</span>`}</span>
      <span class="wk-bar" aria-hidden="true"><i style="height: ${Math.round((load / top) * 100)}%"></i></span><span class="wk-load" aria-hidden="true">${load || "–"}</span></button>`;
  })}</div>`;
}

export function renderSchedule(view) {
  const st = schedState();
  if (st.goal === "improve" && !st.improveSince) { st.improveSince = localToday(); schedSave(st); } // the easier-week cycle counts from here
  const plan = buildSchedule({ state: st }), today = plan.today;
  if (plan.goal === "improve" && plan.capped && !plan.deload && !st.capSince) { st.capSince = today; schedSave(st); } // bike progression counts from here
  const sug = suggestGoal(plan.ts, plan.rd);
  const seg = Object.entries(SCH.goals).map(([k, g]) => h`<button class="seg-btn ${k === plan.goal ? "active" : ""}" data-sch="goal" data-goal="${k}" aria-pressed="${k === plan.goal}">${g.label}${k === sug.goal ? h`<span class="sug-dot" role="img" aria-label="suggested right now" title="Suggested right now"></span>` : ""}</button>`);
  const suggest = sug.goal !== plan.goal
    ? h`<p class="note goal-suggest">Suggested now: <b>${SCH.goals[sug.goal].label}</b>. ${sug.reason} <button class="link-btn" data-sch="suggest" data-goal="${sug.goal}">Switch to ${SCH.goals[sug.goal].label}</button></p>` : "";
  section(view, h`<div class="card-head"><h2>Training plan${plan.deload ? h` <span class="chip-status">Easier week</span>` : ""}</h2></div>
    <div class="tiles plan-tiles">${[
      tile("Cardio load planned", num(plan.planned), `Target ${num(plan.target)}`),
      tile("Training time", dur(plan.minutes * 60), "next 7 days"),
    ]}</div>
    ${weekStrip(plan)}
    <p class="muted small wk-key">Bars show each day's cardio load. A ringed badge is a session you did.</p>
    <div class="seg" role="group" aria-label="Training goal">${seg}</div>
    <p class="note goal-note">${SCH.text[plan.goal]}</p>${suggest}`, "card sched-head");
  if (plan.warnings.length) section(view, h`<h2>Worth a look</h2>${plan.warnings.map((w) => h`<p class="note with-icon">${raw(icon("warning"))}<span>${w.text}</span></p>`)}`);
  plan.days.forEach((d) => {
    const isToday = d.i === 0;
    const el = section(view, h`<div class="card-head day-head"><h2>${fmtDay(d.date, { weekday: "long" })}</h2><span class="day-date">${fmtDay(d.date, { day: "numeric", month: "short" })}</span>${isToday ? h`<span class="today-pill">Today</span>` : d.i === 1 ? h`<span class="muted small">Tomorrow</span>` : ""}<button class="link-btn add-btn" data-sch="add" data-date="${d.date}" aria-label="Add a session on ${fmtDay(d.date)}"><span class="with-icon">${PLUS}<span class="add-txt">Add</span></span></button></div>
      ${d.items.map((it) => sessionHtml(it, d.date))}
      ${d.notes.map((n) => h`<p class="note">${n}</p>`)}`, `card day${isToday ? " today" : ""}`);
    el.id = `day-${d.date}`; el.tabIndex = -1;
  });

  // Last 7 days (collapsed)
  const past = scheduleAdherence(st, today);
  const free = plan.days.find((d) => baseKinds(d.date, st).length === 0);
  const pastRows = past.map((p) => {
    const k = SCH.kinds[p.kind], catchable = p.status === "missed" && (p.kind === "swim" || p.kind.startsWith("lift")) && free && (dayDate(today) - dayDate(p.date)) / 86400000 <= 3;
    const status = p.status === "done" ? "✓ Done" + (p.done.minutes && p.kind !== "climb" ? `, ${p.done.minutes} min` : "") : p.status === "skipped" ? "Skipped" : "Missed";
    return h`<div class="past-row" style="--c: var(${k.color})"><span class="sess-icon">${kindIcon(p.kind)}</span><span class="past-name"><b>${k.label}</b> <span class="muted small">${fmtDay(p.date)}</span></span>
      <span class="chip-status ${p.status}">${status}</span>
      ${p.kind === "climb" && p.status === "done" ? lenPicker(p.id, climbMinutes(p.done.minutes)) : ""}
      ${p.status === "missed" ? h`<button class="link-btn" data-sch="skip" data-id="${p.id}">Skip</button>${p.kind === "climb" ? h`<button class="link-btn" data-sch="done" data-id="${p.id}">Mark done</button>` : ""}${catchable ? h`<button class="link-btn" data-sch="catchup" data-id="${p.id}" data-kind="${p.kind}" data-to="${free.date}">Add on ${fmtDay(free.date, { weekday: "short" })}</button>` : ""}` : ""}</div>`;
  });
  const missed = past.filter((p) => p.status === "missed").length, doneN = past.filter((p) => p.status === "done").length;
  section(view, h`<details><summary>Last 7 days: ${doneN} done${missed ? `, ${missed} missed` : ""}</summary>${pastRows.length ? pastRows : h`<p class="empty">Nothing was planned.</p>`}</details>`);

  section(view, h`<details><summary>How the plan is made</summary>
    <p class="note"><b>Goals.</b> Improve: ${SCH.text.improve} Maintain: ${SCH.text.maintain} Recover: ${SCH.text.recover} The dot on a goal marks the one suggested now. ${sug.reason}</p>
    <p class="note">${plan.why}</p>
    <p class="note"><b>Easier week.</b> In Improve, the week after three normal weeks in a row (counted from when you chose Improve) is easier: about ${Math.round(SCH.deload.mult * 100)}% of the target, with lighter lifts and short optional cardio. <b>Harder bike session.</b> Once weekly volume can't grow any further (extra sessions already at their longest), the weekly bike session gets harder step by step: tempo, threshold, hard intervals, then VO2 intervals. It moves up one step for every ${SCH.hardBikeEvery} hard bike sessions you complete after that point.</p>
    <p class="note"><b>Your fixed week.</b> Lifts take 1 hour, climbing 1 h 45 min (pick another length on the row, 1 h 30 to 4 h) and swims 1 hour (your team sets those). The plan adds 30 to 45 minutes of cardio after upper lifts and climbing, never after lower lifts. Easy bike or run: zone 2${zoneText(2)}, at a pace where you can talk. Tempo bike (one a week in Improve): an easy warm-up, three hard blocks in zone 3${zoneText(3)} with easy gaps between, and an easy cool-down. The set adds up to the session length; open a session's menu to see it. Running from November to April is on a treadmill, so the plan adds one short easy run about every ${SCH.runEveryDays} days. Use a session's menu to move, remove or skip it, and Add on a day to put in any session.</p>
    <p class="note"><b>Weekly target.</b> Your 4-week average load times ${SCH.goals.improve.mult} (Improve), ${SCH.goals.maintain.mult} (Maintain) or ${SCH.goals.recover.mult} (Recover). It never goes more than ${Math.round((SCH.maxRamp - 1) * 100)}% above last week, and it drops when readiness is low or recent load is high. For load, the swim where your legs are fresh (Thursday) counts as the harder one and Tuesday's as the easier one.</p>
    <p class="note"><b>Done and missed.</b> Garmin sessions are matched automatically. Garmin doesn't record climbing, so tick it yourself. Garmin can't tell upper from lower lifts, so a lift counts as done when any strength session is recorded that day.</p>
    <p class="note"><button class="link-btn" data-sch="reset">Reset to the standard week</button></p></details>`);
  calendarCard(view);
  view.querySelectorAll("select[data-len-id]").forEach((el) => el.addEventListener("change", () => setClimbLength(el.dataset.lenId, el.value)));
  view.querySelectorAll("[data-jump]").forEach((el) => el.addEventListener("click", () => {
    const target = document.getElementById(`day-${el.dataset.jump}`);
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    target.focus({ preventScroll: true });
  }));
  view.querySelectorAll("[data-sch]").forEach((el) => el.addEventListener("click", () => {
    if (el.dataset.sch === "more") { const box = el.closest(".sess").querySelector(".sess-actions"); box.toggleAttribute("hidden"); el.setAttribute("aria-expanded", String(!box.hidden)); }
    else schedAction(el.dataset);
  }));
}
