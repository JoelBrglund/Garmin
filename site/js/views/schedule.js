// The Schedule tab: goal selector, 7 day cards with session rows, the add/move sheets and the "Last 7 days" list.

import { calendarCard } from "../../calendar-sync.js";
import { SCH } from "../config.js";
import { addSession, moveSession, removeSession, schedSave } from "../schedule-actions.js";
import {
  baseKinds,
  buildSchedule,
  schedState,
  scheduleAdherence,
  sessionTitle,
  suggestGoal,
  zoneText
} from "../schedule.js";
import { $, render, section } from "../ui.js";
import { dayDate, dur, esc, fmtDay, localToday, num } from "../util.js";

// Add any session to a day. Bike and run ask how long.
function openAddSheet(date, pickKind) {
  const st = schedState(), cur = baseKinds(date, st);
  $("#sheet-title").textContent = pickKind ? `${SCH.kinds[pickKind].label}: how long?` : `Add a session · ${fmtDay(date)}`;
  const finish = (kind, minutes) => { addSession(date, kind, minutes); $("#sheet").hidden = true; render(); };
  if (pickKind) {
    $("#sheet-body").innerHTML = [30, 45, 60, 90].map((m) => `<button class="move-day" data-min="${m}"><b>${m} min</b></button>`).join("");
    $("#sheet-body").querySelectorAll("[data-min]").forEach((b) => b.addEventListener("click", () => finish(pickKind, +b.dataset.min)));
  } else {
    $("#sheet-body").innerHTML = Object.entries(SCH.kinds).map(([k, v]) => {
      const mins = k === "bike" || k === "run" ? "you choose" : `${SCH.minutes[k]} min`;
      return `<button class="move-day add-kind" style="--c: var(${v.color})" data-kind="${k}" ${cur.includes(k) ? "disabled" : ""}><b>${v.icon} ${esc(v.label)}</b><br><span class="muted small">${cur.includes(k) ? "Already on this day" : mins}</span></button>`;
    }).join("");
    $("#sheet-body").querySelectorAll(".add-kind").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.kind === "bike" || b.dataset.kind === "run") openAddSheet(date, b.dataset.kind); else finish(b.dataset.kind);
    }));
  }
  $("#sheet").hidden = false;
}

function openMoveSheet(date, kind) {
  const st = schedState(), plan = buildSchedule({ state: st });
  $("#sheet-title").textContent = `Move ${SCH.kinds[kind].label}`;
  $("#sheet-body").innerHTML = `<p class="note">Pick the day to move it to. Extra cardio is re-planned around the new layout.</p>` + plan.days.map((d) => {
    const cur = baseKinds(d.date, st), off = d.date === date || cur.includes(kind);
    const label = cur.length ? cur.map((k) => SCH.kinds[k].label).join(" + ") : "Free";
    return `<button class="move-day" data-to="${d.date}" ${off ? "disabled" : ""}><b>${esc(fmtDay(d.date))}${d.i === 0 ? " · Today" : ""}</b><br><span class="muted small">${esc(d.date === date ? "Where it is now" : label)}</span></button>`;
  }).join("");
  $("#sheet-body").querySelectorAll(".move-day").forEach((b) => b.addEventListener("click", () => { moveSession(date, kind, b.dataset.to); $("#sheet").hidden = true; render(); }));
  $("#sheet").hidden = false;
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
  const chip = it.done ? `<span class="chip-status">✓ Done</span>` : it.skipped ? `<span class="chip-status">Skipped</span>` : it.optional ? `<span class="chip-status">Optional</span>` : "";
  const mins = (it.done && it.done.minutes) || it.minutes;
  const menu = [];
  if (it.base) {
    menu.push(`<button class="link-btn" data-sch="move" data-date="${date}" data-kind="${it.kind}">Move</button>`);
    menu.push(`<button class="link-btn" data-sch="remove" data-date="${date}" data-kind="${it.kind}">Remove</button>`);
  } else menu.push(`<button class="link-btn" data-sch="skip" data-id="${esc(it.id)}">${it.skipped ? "Undo skip" : "Skip"}</button>`);
  if (it.kind === "climb" && it.done) menu.unshift(`<button class="link-btn" data-sch="done" data-id="${esc(it.id)}">Undo done</button>`);
  const quick = it.kind === "climb" && !it.done ? `<button class="link-btn quick" data-sch="done" data-id="${esc(it.id)}"><span class="q-text">Mark done</span></button>` : "";
  return `<div class="sess compact ${it.skipped ? "skipped" : ""} ${it.done ? "done" : ""}" style="--c: var(${k.color})">
    <div class="sess-top"><span aria-hidden="true">${k.icon}</span><b>${esc(title)}</b>${chip}<span class="sess-dur">${mins ? mins + " min" : ""}</span>${quick}
      <button class="more-btn" data-sch="more" aria-label="More options for ${esc(title)}">⋯</button></div>
    <div class="sess-actions" hidden>${it.text ? `<p class="sess-detail">${esc(it.text)}</p>` : ""}${menu.join("")}</div></div>`;
}

export function renderSchedule(view) {
  const st = schedState();
  if (st.goal === "improve" && !st.improveSince) { st.improveSince = localToday(); schedSave(st); } // the easier-week cycle counts from here
  const plan = buildSchedule({ state: st }), today = plan.today;
  if (plan.goal === "improve" && plan.capped && !plan.deload && !st.capSince) { st.capSince = today; schedSave(st); } // bike progression counts from here
  const sug = suggestGoal(plan.ts, plan.rd);
  const seg = Object.entries(SCH.goals).map(([k, g]) => `<button class="seg-btn ${k === plan.goal ? "active" : ""}" data-sch="goal" data-goal="${k}" aria-pressed="${k === plan.goal}">${g.label}${k === sug.goal ? `<span class="sug-dot" role="img" aria-label="suggested right now" title="Suggested right now"></span>` : ""}</button>`).join("");
  section(view, `<div class="card-head"><h2>Training plan${plan.deload ? ` <span class="chip-status">Easier week</span>` : ""}</h2><span class="plan-stats"><span><b>${num(plan.planned)}</b> cardio load</span><span><b>${dur(plan.minutes * 60)}</b> planned</span></span></div>
    <div class="seg" role="group" aria-label="Training goal">${seg}</div>`);
  if (plan.warnings.length) section(view, `<h2>Worth a look</h2>${plan.warnings.map((w) => `<p class="note">⚠️ ${esc(w.text)}</p>`).join("")}`);
  plan.days.forEach((d) => {
    const isToday = d.i === 0;
    section(view, `<div class="card-head"><h2>${esc(fmtDay(d.date))}</h2><span class="head-right"><span class="muted small">${isToday ? "Today" : d.i === 1 ? "Tomorrow" : ""}</span><button class="link-btn" data-sch="add" data-date="${d.date}" aria-label="Add a session on ${esc(fmtDay(d.date))}">＋ Add</button></span></div>
      ${d.items.map((it) => sessionHtml(it, d.date)).join("")}
      ${d.notes.map((n) => `<p class="note">${esc(n)}</p>`).join("")}`, `card day${isToday ? " today" : ""}`);
  });

  // Last 7 days (collapsed)
  const past = scheduleAdherence(st, today);
  const free = plan.days.find((d) => baseKinds(d.date, st).length === 0);
  const pastRows = past.map((p) => {
    const k = SCH.kinds[p.kind], catchable = p.status === "missed" && (p.kind === "swim" || p.kind.startsWith("lift")) && free && (dayDate(today) - dayDate(p.date)) / 86400000 <= 3;
    return `<div class="past-row" style="--c: var(${k.color})"><span class="past-dot"></span><span>${esc(fmtDay(p.date))} · ${esc(k.label)}</span>
      <span class="chip-status ${p.status}">${p.status === "done" ? "✓ Done" + (p.done.minutes ? ` · ${p.done.minutes} min` : "") : p.status === "skipped" ? "Skipped" : "Missed"}</span>
      ${p.status === "missed" ? `<button class="link-btn" data-sch="skip" data-id="${esc(p.id)}">Skip</button>${p.kind === "climb" ? `<button class="link-btn" data-sch="done" data-id="${esc(p.id)}">Mark done</button>` : ""}${catchable ? `<button class="link-btn" data-sch="catchup" data-id="${esc(p.id)}" data-kind="${p.kind}" data-to="${free.date}">Add on ${esc(fmtDay(free.date, { weekday: "short" }))}</button>` : ""}` : ""}</div>`;
  }).join("");
  const missed = past.filter((p) => p.status === "missed").length, doneN = past.filter((p) => p.status === "done").length;
  section(view, `<details><summary>Last 7 days · ${doneN} done${missed ? ` · ${missed} missed` : ""}</summary>${pastRows || `<p class="empty">Nothing planned.</p>`}</details>`);

  section(view, `<details><summary>How the plan is made</summary>
    <p class="note"><b>Goals.</b> Improve: ${esc(SCH.text.improve)} Maintain: ${esc(SCH.text.maintain)} Recover: ${esc(SCH.text.recover)} The dot on a goal marks the one suggested right now: ${esc(sug.reason)}</p>
    <p class="note">${esc(plan.why)}</p>
    <p class="note"><b>Easier week.</b> In Improve, after three normal weeks in a row (counted from when you chose Improve) the next week is easier: about ${Math.round(SCH.deload.mult * 100)}% of the target, lighter lifts and short optional cardio. <b>Harder bike session.</b> Once weekly volume can't grow any more (extra sessions at their longest), the weekly bike session gets harder step by step: tempo, threshold, hard intervals, then VO2 intervals. It moves up one step for every ${SCH.hardBikeEvery} hard bike sessions you complete after that point. Tap ⋯ on a session to see its details.</p>
    <p class="note">Your fixed week is kept: lifts take 1 hour, climbing 1 hour 45 and swims 1 hour (your team sets those). Extra 30–45 minute cardio (never longer than 45) is added after upper lifts and climbing, never after lower lifts. Easy bike or run: zone 2${zoneText(2)}, conversational. Tempo bike (one a week when improving): an easy warm-up, three hard blocks in zone 3${zoneText(3)} with easy gaps between, and an easy cool-down, sized so the whole set adds up to the session length (tap ⋯ on the session to see it). Running from November to April is on a treadmill, so it is limited to one short easy run about every ${SCH.runEveryDays} days. Tap ⋯ on a session to move, remove or skip it, and use ＋ Add on a day to add any session.</p>
    <p class="note">The week's cardio target comes from your 4-week average load: ${SCH.goals.improve.mult}× to improve, ${SCH.goals.maintain.mult}× to maintain, ${SCH.goals.recover.mult}× to recover, never more than ${Math.round((SCH.maxRamp - 1) * 100)}% above last week, and lower when readiness is low or recent load is high. For load, the swim where your legs are fresh (Thursday) counts as the harder one and Tuesday's as easier.</p>
    <p class="note">Garmin sessions are matched automatically. Climbing isn't on Garmin, so tick it yourself. Garmin can't tell upper from lower lifts, so a lift counts as done when any strength session is recorded that day.</p>
    <p class="note"><button class="link-btn" data-sch="reset">Reset to the standard week</button></p></details>`);
  if (typeof calendarCard === "function") calendarCard(view);
  view.querySelectorAll("[data-sch]").forEach((el) => el.addEventListener("click", () => {
    if (el.dataset.sch === "more") el.closest(".sess").querySelector(".sess-actions").toggleAttribute("hidden");
    else schedAction(el.dataset);
  }));
}
