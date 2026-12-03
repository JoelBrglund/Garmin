// The Schedule tab: goal selector, 7 day cards with session rows, the add/move sheets and the "Last 7 days" list.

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
import { h, raw, setHtml } from "../html.js";
import { activityIcon, icon, SCHEDULE_TYPE } from "../icons.js";
import { $, render, section } from "../ui.js";
import { dayDate, dur, fmtDay, localToday, num } from "../util.js";

// The line icon of a plan session kind (the same set as the Activities list).
const kindIcon = (k) => raw(activityIcon(SCHEDULE_TYPE[k]));

// Add any session to a day. Bike and run ask how long.
function openAddSheet(date, pickKind) {
  const st = schedState(), cur = baseKinds(date, st);
  $("#sheet-title").textContent = pickKind ? `${SCH.kinds[pickKind].label}: how long?` : `Add a session · ${fmtDay(date)}`;
  const finish = (kind, minutes) => { addSession(date, kind, minutes); $("#sheet").hidden = true; render(); };
  if (pickKind) {
    setHtml($("#sheet-body"), h`${[30, 45, 60, 90].map((m) => h`<button class="move-day" data-min="${m}"><b>${m} min</b></button>`)}`);
    $("#sheet-body").querySelectorAll("[data-min]").forEach((b) => b.addEventListener("click", () => finish(pickKind, +b.dataset.min)));
  } else {
    setHtml($("#sheet-body"), h`${Object.entries(SCH.kinds).map(([k, v]) => {
      const mins = k === "bike" || k === "run" ? "you choose" : `${SCH.minutes[k]} min`;
      return h`<button class="move-day add-kind" style="--c: var(${v.color})" data-kind="${k}" ${cur.includes(k) ? "disabled" : ""}><b class="with-icon">${kindIcon(k)}<span>${v.label}</span></b><br><span class="muted small">${cur.includes(k) ? "Already on this day" : mins}</span></button>`;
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
  setHtml($("#sheet-body"), h`<p class="note">Pick the day to move it to. Extra cardio is re-planned around the new layout.</p>${plan.days.map((d) => {
    const cur = baseKinds(d.date, st), off = d.date === date || cur.includes(kind);
    const label = cur.length ? cur.map((k) => SCH.kinds[k].label).join(" + ") : "Free";
    return h`<button class="move-day" data-to="${d.date}" ${off ? "disabled" : ""}><b>${fmtDay(d.date)}${d.i === 0 ? " · Today" : ""}</b><br><span class="muted small">${d.date === date ? "Where it is now" : label}</span></button>`;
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
  if (d.sch === "goal") { st.goal = d.goal; st.improveSince = d.goal === "improve" ? localToday() : null; st.capSince = null; }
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
      <button class="more-btn" data-sch="more" aria-label="More options for ${title}">⋯</button></div>
    <div class="sess-actions" hidden>${it.text ? h`<p class="sess-detail">${it.text}</p>` : ""}${menu}</div></div>`;
}

export function renderSchedule(view) {
  const st = schedState();
  if (st.goal === "improve" && !st.improveSince) { st.improveSince = localToday(); schedSave(st); } // the easier-week cycle counts from here
  const plan = buildSchedule({ state: st }), today = plan.today;
  if (plan.goal === "improve" && plan.capped && !plan.deload && !st.capSince) { st.capSince = today; schedSave(st); } // bike progression counts from here
  const sug = suggestGoal(plan.ts, plan.rd);
  const seg = Object.entries(SCH.goals).map(([k, g]) => h`<button class="seg-btn ${k === plan.goal ? "active" : ""}" data-sch="goal" data-goal="${k}" aria-pressed="${k === plan.goal}">${g.label}${k === sug.goal ? h`<span class="sug-dot" role="img" aria-label="suggested right now" title="Suggested right now"></span>` : ""}</button>`);
  section(view, h`<div class="card-head"><h2>Training plan${plan.deload ? h` <span class="chip-status">Easier week</span>` : ""}</h2><span class="plan-stats"><span><b>${num(plan.planned)}</b> cardio load</span><span><b>${dur(plan.minutes * 60)}</b> planned</span></span></div>
    <div class="seg" role="group" aria-label="Training goal">${seg}</div>`);
  if (plan.warnings.length) section(view, h`<h2>Worth a look</h2>${plan.warnings.map((w) => h`<p class="note with-icon">${raw(icon("warning"))}<span>${w.text}</span></p>`)}`);
  plan.days.forEach((d) => {
    const isToday = d.i === 0;
    section(view, h`<div class="card-head"><h2>${fmtDay(d.date)}</h2><span class="head-right"><span class="muted small">${isToday ? "Today" : d.i === 1 ? "Tomorrow" : ""}</span><button class="link-btn" data-sch="add" data-date="${d.date}" aria-label="Add a session on ${fmtDay(d.date)}">＋ Add</button></span></div>
      ${d.items.map((it) => sessionHtml(it, d.date))}
      ${d.notes.map((n) => h`<p class="note">${n}</p>`)}`, `card day${isToday ? " today" : ""}`);
  });

  // Last 7 days (collapsed)
  const past = scheduleAdherence(st, today);
  const free = plan.days.find((d) => baseKinds(d.date, st).length === 0);
  const pastRows = past.map((p) => {
    const k = SCH.kinds[p.kind], catchable = p.status === "missed" && (p.kind === "swim" || p.kind.startsWith("lift")) && free && (dayDate(today) - dayDate(p.date)) / 86400000 <= 3;
    return h`<div class="past-row" style="--c: var(${k.color})"><span class="past-dot"></span><span>${fmtDay(p.date)} · ${k.label}</span>
      <span class="chip-status ${p.status}">${p.status === "done" ? "✓ Done" + (p.done.minutes && p.kind !== "climb" ? ` · ${p.done.minutes} min` : "") : p.status === "skipped" ? "Skipped" : "Missed"}</span>
      ${p.kind === "climb" && p.status === "done" ? lenPicker(p.id, climbMinutes(p.done.minutes)) : ""}
      ${p.status === "missed" ? h`<button class="link-btn" data-sch="skip" data-id="${p.id}">Skip</button>${p.kind === "climb" ? h`<button class="link-btn" data-sch="done" data-id="${p.id}">Mark done</button>` : ""}${catchable ? h`<button class="link-btn" data-sch="catchup" data-id="${p.id}" data-kind="${p.kind}" data-to="${free.date}">Add on ${fmtDay(free.date, { weekday: "short" })}</button>` : ""}` : ""}</div>`;
  });
  const missed = past.filter((p) => p.status === "missed").length, doneN = past.filter((p) => p.status === "done").length;
  section(view, h`<details><summary>Last 7 days · ${doneN} done${missed ? ` · ${missed} missed` : ""}</summary>${pastRows.length ? pastRows : h`<p class="empty">Nothing planned.</p>`}</details>`);

  section(view, h`<details><summary>How the plan is made</summary>
    <p class="note"><b>Goals.</b> Improve: ${SCH.text.improve} Maintain: ${SCH.text.maintain} Recover: ${SCH.text.recover} The dot on a goal marks the one suggested right now: ${sug.reason}</p>
    <p class="note">${plan.why}</p>
    <p class="note"><b>Easier week.</b> In Improve, after three normal weeks in a row (counted from when you chose Improve) the next week is easier: about ${Math.round(SCH.deload.mult * 100)}% of the target, lighter lifts and short optional cardio. <b>Harder bike session.</b> Once weekly volume can't grow any more (extra sessions at their longest), the weekly bike session gets harder step by step: tempo, threshold, hard intervals, then VO2 intervals. It moves up one step for every ${SCH.hardBikeEvery} hard bike sessions you complete after that point. Tap ⋯ on a session to see its details.</p>
    <p class="note">Your fixed week is kept: lifts take 1 hour, climbing 1 hour 45 unless you pick another length on the row (1 h 30 to 4 h) and swims 1 hour (your team sets those). Extra 30–45 minute cardio (never longer than 45) is added after upper lifts and climbing, never after lower lifts. Easy bike or run: zone 2${zoneText(2)}, conversational. Tempo bike (one a week when improving): an easy warm-up, three hard blocks in zone 3${zoneText(3)} with easy gaps between, and an easy cool-down, sized so the whole set adds up to the session length (tap ⋯ on the session to see it). Running from November to April is on a treadmill, so it is limited to one short easy run about every ${SCH.runEveryDays} days. Tap ⋯ on a session to move, remove or skip it, and use ＋ Add on a day to add any session.</p>
    <p class="note">The week's cardio target comes from your 4-week average load: ${SCH.goals.improve.mult}× to improve, ${SCH.goals.maintain.mult}× to maintain, ${SCH.goals.recover.mult}× to recover, never more than ${Math.round((SCH.maxRamp - 1) * 100)}% above last week, and lower when readiness is low or recent load is high. For load, the swim where your legs are fresh (Thursday) counts as the harder one and Tuesday's as easier.</p>
    <p class="note">Garmin sessions are matched automatically. Climbing isn't on Garmin, so tick it yourself. Garmin can't tell upper from lower lifts, so a lift counts as done when any strength session is recorded that day.</p>
    <p class="note"><button class="link-btn" data-sch="reset">Reset to the standard week</button></p></details>`);
  calendarCard(view);
  view.querySelectorAll("select[data-len-id]").forEach((el) => el.addEventListener("change", () => setClimbLength(el.dataset.lenId, el.value)));
  view.querySelectorAll("[data-sch]").forEach((el) => el.addEventListener("click", () => {
    if (el.dataset.sch === "more") el.closest(".sess").querySelector(".sess-actions").toggleAttribute("hidden");
    else schedAction(el.dataset);
  }));
}
