// The four raw readings (HRV, resting heart rate, sleep, training load). Each is a figure, a status word and a thin track that
// shows where the reading sits inside the person's own usual range. It is a position, not a score out of 100.
import { CountUp } from "../../components/CountUp.jsx";
import { StatusDot } from "../../components/StatusDot.jsx";
import { TRACK } from "./model.js";
import s from "./Readings.module.css";

function RangeTrack({ pct, level }) {
  return (
    <div class={s.track} aria-hidden="true">
      <span class={s.band} style={{ left: `${TRACK.from}%`, width: `${TRACK.to - TRACK.from}%` }} />
      <span class={`${s.dot} ${s[level] || ""}`} style={{ left: `${pct}%` }} />
    </div>
  );
}

function Reading({ r }) {
  return (
    <div class={s.reading}>
      <div class={s.label}>{r.label}</div>
      <div class={s.value}><CountUp value={r.value} />{r.unit && <small>{r.unit}</small>}</div>
      {r.status && <StatusDot level={r.level}>{r.status}</StatusDot>}
      {r.track && r.track.pct !== null && <RangeTrack pct={r.track.pct} level={r.level} />}
      {r.lines.map((l) => <p class={s.line} key={l}>{l}</p>)}
    </div>
  );
}

export const Readings = ({ items }) => <div class={s.grid}>{items.map((r) => <Reading key={r.kind} r={r} />)}</div>;
