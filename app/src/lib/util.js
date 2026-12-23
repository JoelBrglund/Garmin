// Small helpers with no DOM: storage wrapper, number/date/duration formatting, statistics and activity classifiers.
// Anything that needs the loaded data reads it through the shared state (state.js).

import { DATA } from "./state.js";

export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

// A day counts once Garmin has returned something for it. Today often has only a weigh-in until the watch syncs.
export const hasDayData = (d) => nz(d.rhr) || !!d.hrv || !!d.sleep || nz(d.steps);
export const latestDate = () => { const d = [...DATA.days].reverse().find(hasDayData) || DATA.days[DATA.days.length - 1]; return d ? d.date : localToday(); };

export function localToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: DATA.timezone }).format(new Date());
}

export const metric = () => DATA.units !== "statute";
export const nz = (v) => v !== null && v !== undefined && !Number.isNaN(v);
export const num = (v, digits = 0) => nz(v) ? Number(v).toLocaleString("en-GB", { maximumFractionDigits: digits, minimumFractionDigits: digits }).replace("-", "\u2212") : "–";
export const pad2 = (n) => String(n).padStart(2, "0");
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function humanize(key) {
  if (!key) return "";
  const s = String(key).replace(/_\d+$/, "").replace(/_/g, " ").toLowerCase().replace(/\bbb\b/g, "Body Battery").replace(/\bhrv\b/g, "HRV");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function dur(sec, style = "hm") { // "7h 14m", "45:49" (clock) or "45m 49s" (exact)
  if (!nz(sec)) return "–";
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (style === "exact") return `${h ? `${h}h ` : ""}${h ? pad2(m) : m}m ${pad2(s)}s`;
  if (style === "clock") return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
  return h ? `${h}h ${pad2(m)}m` : `${m}m`;
}

export function dist(m, digits) {
  if (!nz(m)) return "–";
  if (metric()) return m < 1000 ? `${num(m)}\u00a0m` : `${num(m / 1000, digits ?? 2)}\u00a0km`;
  const mi = m / 1609.344;
  return mi < 0.1 ? `${num(m * 3.28084)}\u00a0ft` : `${num(mi, digits ?? 2)}\u00a0mi`;
}
export const elev = (m) => !nz(m) ? "–" : metric() ? `${num(m)}\u00a0m` : `${num(m * 3.28084)}\u00a0ft`;
export const weight = (kg) => !nz(kg) ? "–" : metric() ? `${num(kg, 1)}\u00a0kg` : `${num(kg * 2.20462, 1)}\u00a0lb`;
export const temp = (c) => !nz(c) ? "–" : metric() ? `${num(c)}\u00a0°C` : `${num(c * 9 / 5 + 32)}\u00a0°F`;

export function pace(mps, per = metric() ? 1000 : 1609.344) {
  if (!nz(mps) || mps <= 0) return "–";
  return dur(per / mps, "clock");
}
export const paceUnit = () => metric() ? "/km" : "/mi";
export const speed = (mps) => !nz(mps) ? "–" : metric() ? `${num(mps * 3.6, 1)}\u00a0km/h` : `${num(mps * 2.23694, 1)}\u00a0mph`;

export const dayDate = (s) => new Date(`${s}T00:00:00Z`);
export function fmtDay(s, opts = { weekday: "short", day: "numeric", month: "short" }) {
  return dayDate(s).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
}
export function relDay(s) {
  const t = localToday();
  const diff = Math.round((dayDate(t) - dayDate(s)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return fmtDay(s, { weekday: "long", day: "numeric", month: "long" });
}
// Garmin "local" timestamps are already in local time, so format them as UTC.
export function clockLocal(ms) {
  if (!nz(ms)) return "–";
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: DATA.timeFormat === "12", timeZone: "UTC" });
}
// Real (GMT) timestamps are shown in the Garmin profile's time zone.
export function clockReal(ms) {
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: DATA.timeFormat === "12", timeZone: DATA.timezone });
}
export function clockStr(s) { // "2026-10-23 12:23:12" or ISO, already local
  if (!s) return "–";
  const d = new Date(String(s).replace(" ", "T") + (String(s).endsWith("Z") ? "" : "Z"));
  return clockLocal(d.getTime());
}

export function ago(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export const avg = (vals) => { const v = vals.filter(nz); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
// Average of the last n values at each point (smooths out day-to-day noise).
export const rolling = (vals, n = 7) => vals.map((_, i) => {
  const w = vals.slice(Math.max(0, i - n + 1), i + 1).filter(nz);
  return w.length >= 3 ? w.reduce((a, b) => a + b, 0) / w.length : null;
});
// Your personal baseline: average of the n days before dateStr.
export const baseline = (pick, dateStr, n = 30) => avg(DATA.days.filter((d) => d.date < dateStr).slice(-n).map(pick));
export function vsBaseline(v, base, unit) {
  if (!nz(v) || !nz(base)) return "";
  const diff = Math.round(v - base);
  if (!diff) return `Same as your 30-day average`;
  return `${Math.abs(diff)} ${unit} ${diff < 0 ? "below" : "above"} your 30-day avg (${num(base)})`;
}
export const actDate = (a) => a.startTimeLocal.slice(0, 10);
export const mondayOf = (dateStr) => { const d = dayDate(dateStr); return new Date(d - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10); };
export const addDays = (dateStr, n) => new Date(+dayDate(dateStr) + n * 86400000).toISOString().slice(0, 10);
// Totals per Monday-to-Sunday week: [{ s: "YYYY-MM-DD", v: number }], oldest first.
export function weekly(acts, value, weeks = 12) {
  const last = mondayOf(localToday()), out = [];
  for (let k = weeks - 1; k >= 0; k--) {
    const s = addDays(last, -7 * k), e = addDays(s, 7);
    out.push({ s, v: acts.filter((a) => actDate(a) >= s && actDate(a) < e).reduce((x, a) => x + (value(a) || 0), 0) });
  }
  return out;
}
export const isRealRun = (a) => /run/.test(a.type) && a.distance > 0;

export const median = (vals) => { const v = vals.filter(nz).sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };

// Compares a recent value with an earlier one. Returns "up" (better), "down" (worse) or "flat".
export function judge(cur, prev, tol, { relative = true, lowerIsBetter = false } = {}) {
  const change = relative ? (cur - prev) / prev : cur - prev;
  const better = lowerIsBetter ? -change : change;
  return better > tol ? "up" : better < -tol ? "down" : "flat";
}

export const isStrength = (a) => a.type === "strength_training";

// Stair climbing is not rock climbing, and Garmin calls indoor wall climbing "bouldering" or "indoor_climbing".
export const actColorVar = (type) => /stair/.test(type) ? null : /swim/.test(type) ? "--act-swim" : /run/.test(type) ? "--act-run" : /cycl|bik|ride/.test(type) ? "--act-bike"
  : type === "strength_training" ? "--act-strength" : /walk|hik/.test(type) ? "--act-walk" : /climb|bould/.test(type) ? "--act-climb" : null;

/** "#338ced" -> "rgba(51,140,237,0.18)". Falls back to the input for non-hex values. */
export function withAlpha(color, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return color;
  const v = parseInt(m[1], 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
}

/** Indices of values that have no neighbour on either side (a line cannot show them, so they get a dot). */
export function isolated(values) {
  const ok = (v) => typeof v === "number" && Number.isFinite(v);
  const out = [];
  values.forEach((v, i) => { if (ok(v) && !ok(values[i - 1]) && !ok(values[i + 1])) out.push(i); });
  return out;
}

export const isSwim = (a) => /swim/.test(a.type);
export const isRun = (a) => /run|walk|hik/.test(a.type);
export const isRide = (a) => /cycl|bik|ride/.test(a.type);
// Swims count the whole session, rests included (elapsed time), not just time spent swimming.
export const actTime = (a) => (isSwim(a) ? a.elapsedDuration || a.duration : a.duration) || 0;
