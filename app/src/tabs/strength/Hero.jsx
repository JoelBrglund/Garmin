// Top of the tab, the only raised card: the gym status word and why, this week, and load against the 4-week average.
import { Fold } from "../../components/Fold.jsx";
import { StatusDot } from "../../components/StatusDot.jsx";
import { Tile } from "../../components/Tile.jsx";
import { Card } from "../../components/Card.jsx";
import { ratioTrack, howText } from "./model.js";
import { num } from "../../lib/util.js";
import { List } from "./List.jsx";
import s from "./Hero.module.css";

function RatioTrack({ ratio }) {
  const t = ratioTrack(ratio);
  if (!t) return null;
  return (
    <div class={s.ratio} role="img" aria-label={t.label}>
      <div class={s.track}>
        <span class={s.band} style={{ left: `${t.from}%`, width: `${t.to - t.from}%` }} />
        <span class={s.dot} style={{ left: `${t.pct}%` }} />
      </div>
      <div class={s.ends} aria-hidden="true"><span>0</span><span style={{ left: `${t.from}%` }}>0.8</span><span style={{ left: `${t.to}%` }}>1.5</span></div>
    </div>
  );
}

export function Hero({ hero }) {
  return (
    <Card raised class={s.hero}>
      <div class={s.status}><StatusDot level={hero.tone} big>{hero.label}</StatusDot></div>
      {hero.reason && <p class={s.reason}>{hero.reason}</p>}
      <h2 class={s.sub}>This week</h2>
      <div class={s.tiles}>
        <Tile label="Sessions" value={hero.week.sessions} />
        <Tile label="Hard sets" value={hero.week.sets} sub="warm-ups excluded" />
        <Tile label="Volume" value={hero.week.volume} sub="weight × reps" />
      </div>
      <h2 class={s.sub}>Load against your average</h2>
      <div class={s.tiles}>
        <Tile label="Last 7 days" value={hero.load.d7} />
        <Tile label="Weekly average" value={hero.load.avg} sub="last 4 weeks" />
        <Tile label="Load ratio" value={hero.load.ratio === null ? "–" : num(hero.load.ratio, 2)} unit={hero.load.ratio === null ? undefined : "×"}>
          <RatioTrack ratio={hero.load.ratio} />
        </Tile>
      </div>
      <div class={s.folds}>
        <Fold id="str-signals" title="Strength signals">
          {hero.signals.length
            ? <List items={hero.signals.map((x) => ({ label: x.label, value: <span class={s.signal}><b>{x.word}</b><span class="muted small">{x.detail}</span></span> }))} />
            : <p class="empty">Not enough data yet.</p>}
          {hero.lifts.length > 0 && <><h3 class={s.lifts}>Main lifts, estimated 1RM</h3><List items={hero.lifts.map((l) => ({ label: l.name, value: <span class={s.signal}><b>{l.now}</b><span class="muted small">{l.before}</span></span> }))} /></>}
        </Fold>
        <Fold id="str-how" title="How this is calculated">
          {howText().map((t) => <p class="note" key={t}>{t}</p>)}
        </Fold>
      </div>
    </Card>
  );
}
