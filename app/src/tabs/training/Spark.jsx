// The little trend line in a glance tile: a line, a soft area under it and a dot on the latest value. No axes.
// It stretches over the tile (preserveAspectRatio none); the dot is a normal element placed in percent, so it stays round.
import { dur, num } from "../../lib/util.js";
import { sparkGeometry } from "./spark.js";
import s from "./Spark.module.css";

const formatter = (spark) => (spark.kind === "pace" ? (v) => `${dur(100 / v, "clock")} per 100` : (v) => num(v, spark.digits ?? 1));

export function Spark({ spark }) {
  const g = spark && sparkGeometry(spark.values);
  if (!g || g.count < 2) return null;
  const fmt = formatter(spark);
  const label = `${spark.name}: latest ${fmt(g.latest)}, range ${fmt(g.min)} to ${fmt(g.max)}`;
  return (
    <span class={s.spark} role="img" aria-label={label}>
      <span class={s.plot}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {g.area && <path class={s.area} d={g.area} />}
          {g.line && <path class={s.line} d={g.line} />}
        </svg>
        <i class={s.dot} style={{ left: `${g.last.x}%`, top: `${g.last.y}%` }} />
      </span>
    </span>
  );
}
