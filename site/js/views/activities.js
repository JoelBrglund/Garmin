// The Activities tab, the activity list used elsewhere and the activity detail sheet.

import { chartCard } from "../charts.js";
import { exName, hevyLoad, hevyStats, lift, volText } from "../hevy.js";
import { h, joinHtml, raw, rowItems, rows, setHtml, stackBar, tile } from "../html.js";
import { activityIcon, icon, iconTile } from "../icons.js";
import { DATA, state } from "../state.js";
import { $, css, render, section } from "../ui.js";
import {
  actDate,
  actTime,
  addDays,
  clockStr,
  dist,
  dur,
  elev,
  fmtDay,
  humanize,
  isRide,
  isRun,
  isSwim,
  localToday,
  metric,
  mondayOf,
  num,
  nz,
  pace,
  paceUnit,
  speed,
  temp,
  weekly,
  weight
} from "../util.js";

/* ---------- Activities ---------- */

function swimPace(mps) { // per 100 m (or 100 yd)
  const per = metric() ? 100 : 91.44;
  return nz(mps) && mps > 0 ? `${dur(per / mps, "clock")} ${metric() ? "/100 m" : "/100 yd"}` : "–";
}

function actSpeed(a) {
  if (isSwim(a)) return swimPace(a.averageSpeed);
  if (isRide(a)) return speed(a.averageSpeed);
  if (a.distance > 0) return `${pace(a.averageSpeed)} ${paceUnit()}`;
  return null;
}

function actSummary(a) {
  const st = [];
  if (a.distance > 0) st.push(["", dist(a.distance)]);
  st.push(["", dur(actTime(a), "clock")]);
  const sp = actSpeed(a); if (sp) st.push(["", sp]);
  if (a.hevy) {
    const hs = hevyStats(a.hevy);
    st.push(["", `${num(hs.exercises)} exercises`], ["Sets", num(hs.sets)], ["", volText(hs.volume)]);
  } else {
    if (a.totalSets) st.push(["Sets", num(a.activeSets ?? a.totalSets)]);
    if (a.totalReps) st.push(["Reps", num(a.totalReps)]);
  }
  if (a.averageHR) st.push([h`${raw(icon("heart"))}<span class="sr-only">Heart rate </span>`, `${num(a.averageHR)} bpm`]);
  if (a.trainingEffectLabel) st.push(["", humanize(a.trainingEffectLabel)]);
  return h`${st.map(([k, v]) => h`<span>${k ? h`${k} ` : ""}<b>${v}</b></span>`)}`;
}

function actItem(a) {
  const when = `${fmtDay(a.startTimeLocal.slice(0, 10))} · ${clockStr(a.startTimeLocal)}`;
  return h`<button class="act" data-act="${a.activityId}">
    ${raw(iconTile(a.type))}
    <span><span class="act-name">${a.activityName || humanize(a.type)}</span>
    <span class="act-meta"> · ${humanize(a.type)}</span>
    <div class="act-meta">${when}${a.locationName ? " · " + a.locationName : ""}</div>
    <div class="act-stats">${actSummary(a)}</div></span></button>`;
}

export function actList(list, empty = "No activities.") {
  return list.length ? h`${list.map(actItem)}` : h`<p class="empty">${empty}</p>`;
}

const HR_COLORS = () => ["--o1", "--o2", "--o3", "--o4", "--o5"].map(css);
function zones(a, prefix, label) {
  const vals = [1, 2, 3, 4, 5].map((z) => a[`${prefix}${z}`] || 0);
  if (!vals.some((v) => v > 0)) return "";
  const c = HR_COLORS();
  return h`<h3 style="margin-top:10px">${label}</h3>${stackBar(vals.map((v, i) => ({ label: `Zone ${i + 1}`, value: v, color: c[i], text: dur(v, "clock") })))}`;
}

const KNOWN = new Set(["activityId", "activityName", "type", "startTimeLocal", "startTimeGMT", "endTimeGMT", "beginTimestamp",
  "sportTypeId", "eventType", "exerciseSets", "manufacturer", "isFavorite", "favorite", "hasImages", "hasVideo", "isParent", "parent",
  "isAutoCalcCalories", "autoCalcCalories", "isElevationCorrected", "elevationCorrected", "isDecoDive", "decoDive", "qualifyingDive",
  "isManualActivity", "manualActivity", "isPR", "pr", "deviceId", "unitOfPoolLength"]);

// The detail sheet is a list of cards, one function each. u(...) marks the Garmin fields a card shows, so that
// "All other fields" at the bottom lists only what was not shown anywhere else.
const secCard = (title, list) => (rowItems(list).length ? h`<section class="card"><h2>${title}</h2>${rows(list)}</section>` : "");

function overviewCard(a, u) {
  // Calories, intensity minutes, Body Battery etc. are left to "All other fields" at the bottom.
  u("duration", "movingDuration", "elapsedDuration", "distance", "averageSpeed", "maxSpeed", "avgGradeAdjustedSpeed", "steps", "lapCount", "locationName");
  return secCard("Overview", [
    ["Date", `${fmtDay(a.startTimeLocal.slice(0, 10), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`],
    ["Start", clockStr(a.startTimeLocal)],
    ["Location", a.locationName ? a.locationName : null],
    ["Distance", a.distance > 0 ? dist(a.distance) : null],
    ...(isSwim(a) ? [
      ["Total time", dur(actTime(a), "clock")],
      ["Swim time", a.movingDuration ? dur(a.movingDuration, "clock") : null],
      ["Rest time", a.movingDuration ? dur(Math.max(0, actTime(a) - a.movingDuration), "clock") : null],
    ] : [
      ["Time", dur(a.duration, "clock")],
      ["Moving time", a.movingDuration && Math.abs(a.movingDuration - a.duration) > 5 ? dur(a.movingDuration, "clock") : null],
      ["Elapsed time", a.elapsedDuration && Math.abs(a.elapsedDuration - a.duration) > 5 ? dur(a.elapsedDuration, "clock") : null],
    ]),
    [isRide(a) ? "Avg speed" : isSwim(a) ? "Avg pace (while swimming)" : "Avg pace", actSpeed(a)],
    [isRide(a) ? "Max speed" : "Best pace", a.maxSpeed && a.distance > 0 && !isSwim(a) ? (isRide(a) ? speed(a.maxSpeed) : `${pace(a.maxSpeed)} ${paceUnit()}`) : null],
    ["Grade adjusted pace", a.avgGradeAdjustedSpeed && isRun(a) ? `${pace(a.avgGradeAdjustedSpeed)} ${paceUnit()}` : null],
    ["Steps", a.steps ? num(a.steps) : null],
    ["Laps", a.lapCount ? num(a.lapCount) : null],
  ]);
}

function heartRateCard(a, u) {
  u("averageHR", "maxHR", "minHR");
  for (let z = 1; z <= 5; z++) u(`hrTimeInZone_${z}`, `powerTimeInZone_${z}`);
  if (!(a.averageHR || a.maxHR)) return "";
  return h`<section class="card"><h2>Heart rate</h2>${rows([["Average", a.averageHR ? `${num(a.averageHR)} bpm` : null], ["Max", a.maxHR ? `${num(a.maxHR)} bpm` : null]])}${zones(a, "hrTimeInZone_", "Time in heart rate zones")}</section>`;
}

function trainingEffectCard(a, u) {
  u("aerobicTrainingEffect", "anaerobicTrainingEffect", "aerobicTrainingEffectMessage", "anaerobicTrainingEffectMessage", "trainingEffectLabel", "activityTrainingLoad");
  return secCard("Training effect", [
    ["Primary benefit", a.trainingEffectLabel ? humanize(a.trainingEffectLabel) : null],
    ["Aerobic", nz(a.aerobicTrainingEffect) ? h`${num(a.aerobicTrainingEffect, 1)} <span class="muted">${humanize(a.aerobicTrainingEffectMessage)}</span>` : null],
    ["Anaerobic", nz(a.anaerobicTrainingEffect) ? h`${num(a.anaerobicTrainingEffect, 1)} <span class="muted">${humanize(a.anaerobicTrainingEffectMessage)}</span>` : null],
    ["Training load", nz(a.activityTrainingLoad) ? num(a.activityTrainingLoad) : null],
  ]);
}

function runningCards(a, u) {
  u("averageRunningCadenceInStepsPerMinute", "maxRunningCadenceInStepsPerMinute", "maxDoubleCadence", "avgStrideLength", "avgGroundContactTime",
    "avgVerticalOscillation", "avgVerticalRatio", "avgPower", "maxPower", "normPower");
  const dynamics = secCard("Running dynamics & power", [
    ["Avg cadence", a.averageRunningCadenceInStepsPerMinute ? `${num(a.averageRunningCadenceInStepsPerMinute)} spm` : null],
    ["Max cadence", a.maxRunningCadenceInStepsPerMinute ? `${num(a.maxRunningCadenceInStepsPerMinute)} spm` : null],
    ["Stride length", a.avgStrideLength ? (metric() ? `${num(a.avgStrideLength / 100, 2)} m` : `${num(a.avgStrideLength / 30.48, 2)} ft`) : null],
    ["Ground contact time", a.avgGroundContactTime ? `${num(a.avgGroundContactTime)} ms` : null],
    ["Vertical oscillation", a.avgVerticalOscillation ? `${num(a.avgVerticalOscillation, 1)} cm` : null],
    ["Vertical ratio", a.avgVerticalRatio ? `${num(a.avgVerticalRatio, 1)} %` : null],
    ["Avg power", a.avgPower ? `${num(a.avgPower)} W` : null],
    ["Max power", a.maxPower ? `${num(a.maxPower)} W` : null],
    ["Normalized power", a.normPower ? `${num(a.normPower)} W` : null],
  ]);
  const pz = zones(a, "powerTimeInZone_", "Time in power zones");
  return [dynamics, pz ? h`<section class="card">${pz}</section>` : ""];
}

function swimmingCard(a, u) {
  u("poolLength", "activeLengths", "strokes", "avgStrokes", "averageSwolf", "averageSwimCadenceInStrokesPerMinute", "avgStrokeDistance");
  if (!isSwim(a)) return "";
  return secCard("Swimming", [
    ["Pool length", a.poolLength ? `${num(a.poolLength / 100, 1)} m` : null],
    ["Lengths", a.activeLengths ? num(a.activeLengths) : null],
    ["Total strokes", a.strokes ? num(a.strokes) : null],
    ["Avg strokes per length", a.avgStrokes ? num(a.avgStrokes, 1) : null],
    ["Avg SWOLF", a.averageSwolf ? num(a.averageSwolf) : null],
    ["Avg stroke rate", a.averageSwimCadenceInStrokesPerMinute ? `${num(a.averageSwimCadenceInStrokesPerMinute)} strokes/min` : null],
    ["Avg distance per stroke", a.avgStrokeDistance ? `${num(a.avgStrokeDistance, 2)} m` : null],
  ]);
}

// Strength: exercises and sets from Hevy when linked, otherwise Garmin's own (coarse) exercise summary.
function strengthCard(a, u) {
  u("totalSets", "activeSets", "totalReps");
  if (a.hevy) {
    const hv = hevyStats(a.hevy);
    const setText = (x) => `${x.kg > 0 ? lift(x.kg) + " × " : ""}${num(x.reps)}`;
    const tbl = a.hevy.exercises.map((ex) => h`<tr><td>${exName(ex)}</td><td>${joinHtml((ex.sets || []).map((x) => (x.type === "warmup" ? h`<span class="muted">${setText(x)}</span>` : setText(x))), ", ")}</td></tr>`);
    return h`<section class="card"><h2>Strength · from Hevy</h2>${rows([["Exercises", num(hv.exercises)], ["Hard sets", num(hv.sets)], ["Volume", volText(hv.volume)], ["Gym load", num(hevyLoad(a.hevy))]])}
      <div class="table-wrap" tabindex="0" role="region" aria-label="Exercises and sets"><table><tr><th>Exercise</th><th>Sets (warm-ups grey)</th></tr>${tbl}</table></div></section>`;
  }
  if (!(a.totalSets || a.exerciseSets)) return "";
  const ex = (a.exerciseSets || []).filter((x) => x.sets);
  const table = ex.length ? h`<div class="table-wrap" tabindex="0" role="region" aria-label="Exercise summary"><table><tr><th>Exercise</th><th>Sets</th><th>Reps</th><th>Volume</th><th>Time</th></tr>${ex.map((x) =>
    h`<tr><td>${humanize(x.category)}</td><td>${num(x.sets)}</td><td>${num(x.reps)}</td><td>${x.volume ? weight(x.volume / 1000) : "–"}</td><td>${dur((x.duration || 0) / 1000, "clock")}</td></tr>`)}</table></div>` : "";
  return h`<section class="card"><h2>Strength</h2>${rows([["Sets", num(a.activeSets ?? a.totalSets)], ["Reps", num(a.totalReps)]])}${table}</section>`;
}

function elevationCard(a, u) {
  u("elevationGain", "elevationLoss", "minElevation", "maxElevation", "avgElevation", "maxVerticalSpeed", "minTemperature", "maxTemperature");
  return secCard("Elevation & temperature", [
    ["Total ascent", a.elevationGain ? elev(a.elevationGain) : null],
    ["Total descent", a.elevationLoss ? elev(a.elevationLoss) : null],
    ["Min / max elevation", nz(a.minElevation) ? `${elev(a.minElevation)} / ${elev(a.maxElevation)}` : null],
    ["Temperature", nz(a.minTemperature) ? `${temp(a.minTemperature)} – ${temp(a.maxTemperature)}` : null],
  ]);
}

function splitsCard(a, u) {
  const splits = Object.keys(a).filter((k) => k.startsWith("fastestSplit_"));
  u(...splits);
  if (!splits.length) return "";
  const label = (m) => ({ 1000: "1 km", 1609: "1 mile", 5000: "5 km", 10000: "10 km", 21098: "Half marathon", 42195: "Marathon" }[m] || `${m} m`);
  return secCard("Fastest splits", splits.map((k) => +k.split("_")[1]).sort((x, y) => x - y)
    .map((m) => [label(m), dur(a[`fastestSplit_${m}`], "clock")]));
}

// Anything else Garmin sent, so nothing is hidden.
function otherFieldsCard(a, used) {
  const rest = Object.keys(a).filter((k) => !used.has(k) && (typeof a[k] === "number" || typeof a[k] === "string"));
  if (!rest.length) return "";
  return h`<section class="card"><details><summary>All other fields (${rest.length})</summary>${rows(rest.map((k) => [humanize(k.replace(/([a-z])([A-Z])/g, "$1_$2")), typeof a[k] === "number" ? num(a[k], 2) : a[k]]))}</details></section>`;
}

function openActivity(id) {
  const a = DATA.activities.find((x) => String(x.activityId) === String(id));
  if (!a) return;
  const used = new Set(KNOWN);
  const u = (...keys) => { keys.forEach((k) => used.add(k)); };
  const cards = [overviewCard(a, u), heartRateCard(a, u), trainingEffectCard(a, u), runningCards(a, u), swimmingCard(a, u),
    strengthCard(a, u), elevationCard(a, u), splitsCard(a, u), otherFieldsCard(a, used)];

  setHtml($("#sheet-title"), h`<span class="with-icon">${raw(activityIcon(a.type))}<span>${a.activityName || humanize(a.type)}</span></span>`);
  setHtml($("#sheet-body"), h`<div class="grid2" style="grid-template-columns:1fr">${cards}</div>`);
  sheetOpener = document.activeElement; // keyboard users: focus moves into the dialog and comes back here on close
  $("#sheet").hidden = false;
  $("#sheet-body").parentElement.scrollTop = 0;
  $("#sheet-close").focus({ preventScroll: true });
}

let sheetOpener = null;
function closeSheet() {
  if ($("#sheet").hidden) return;
  $("#sheet").hidden = true;
  if (sheetOpener && sheetOpener.isConnected) sheetOpener.focus({ preventScroll: true });
  sheetOpener = null;
}

export function bindActivities() {
  $("#sheet-close").addEventListener("click", closeSheet);
  $("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });
  addEventListener("keydown", (e) => {
    if ($("#sheet").hidden) return;
    if (e.key === "Escape") return closeSheet();
    if (e.key !== "Tab") return; // keep Tab inside the open dialog (it is aria-modal)
    const stops = [...$("#sheet").querySelectorAll("button, a[href], summary, input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent !== null);
    if (!stops.length) return;
    const first = stops[0], last = stops[stops.length - 1], inside = $("#sheet").contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) openActivity(b.dataset.act); });
}

export function renderActivities(view) {
  const types = [...new Set(DATA.activities.map((a) => a.type))];
  const chips = section(view, h`${["all", ...types].map((t) =>
    h`<button class="chip ${state.actType === t ? "active" : ""}" data-type="${t}">${t === "all" ? "All" : h`<span class="with-icon">${raw(activityIcon(t))}<span>${humanize(t)}</span></span>`}</button>`)}`, "chips");
  chips.querySelectorAll(".chip").forEach((b) => b.onclick = () => { state.actType = b.dataset.type; render(); });
  const list = DATA.activities.filter((a) => state.actType === "all" || a.type === state.actType);

  // Totals for this week and last 4 weeks
  const monday = mondayOf(localToday()), four = addDays(localToday(), -27);
  const sum = (arr) => ({ n: arr.length, t: arr.reduce((x, a) => x + actTime(a), 0), d: arr.reduce((x, a) => x + (a.distance || 0), 0) });
  const wk = sum(list.filter((a) => actDate(a) >= monday));
  const m4 = sum(list.filter((a) => actDate(a) >= four));
  section(view, h`${[
    tile("This week", h`${num(wk.n)}<small> workouts</small>`, `${dur(wk.t)}${wk.d ? " · " + dist(wk.d, 1) : ""}`),
    tile("Last 4 weeks", h`${num(m4.n)}<small> workouts</small>`, `${dur(m4.t)}${m4.d ? " · " + dist(m4.d, 1) : ""}`),
  ]}`, "tiles");

  const weeks = weekly(list, (a) => actTime(a) / 3600, 12);
  chartCard(view, "Training time per week", {
    type: "bar", labels: weeks.map((w) => fmtDay(w.s, { day: "numeric", month: "short" })), tipLabels: weeks.map((w) => `Week of ${fmtDay(w.s)}`),
    series: [{ name: "Hours", color: css("--s1"), values: weeks.map((w) => w.v) }], yFmt: (v) => dur(v * 3600), axisFmt: (v) => `${v}h`, xName: "Week",
  });

  const SHOWN = 7, rest = list.slice(SHOWN);
  section(view, h`<h2>${list.length} ${state.actType === "all" ? "activities" : humanize(state.actType)}</h2>${actList(list.slice(0, SHOWN))}
    ${rest.length ? h`<details><summary>Show all ${list.length} (${rest.length} more)</summary>${rest.map(actItem)}</details>` : ""}`);
}
