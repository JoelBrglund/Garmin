// Living style guide: every shared component once, with synthetic numbers. Open the app and add #components to the
// address (after unlocking). Loaded on demand (separate chunk), so it costs nothing in normal use. The accessibility
// and CSP checks in scripts/e2e.mjs run against this page too.
import { useState } from "preact/hooks";
import { Banner } from "../components/Banner.jsx";
import { Board } from "../components/Board.jsx";
import { Button } from "../components/Button.jsx";
import { Card, SectionTitle } from "../components/Card.jsx";
import { Chart } from "../components/Chart.jsx";
import { Chip, ChipRow } from "../components/Chip.jsx";
import { Dial } from "../components/Dial.jsx";
import { Empty } from "../components/Empty.jsx";
import { DayPicker } from "../components/DayPicker.jsx";
import { Fold } from "../components/Fold.jsx";
import { ActivityTile, Icon } from "../components/Icon.jsx";
import { Meter, StackBar } from "../components/Meter.jsx";
import { Metric } from "../components/Metric.jsx";
import { Rows } from "../components/Rows.jsx";
import { Skeleton } from "../components/Skeleton.jsx";
import { Segmented } from "../components/Segmented.jsx";
import { openSheet } from "../components/Sheet.jsx";
import { Status, StatusDot } from "../components/StatusDot.jsx";
import { Hero, Tile, Tiles } from "../components/Tile.jsx";
import { ICON_NAMES } from "../lib/icons.js";

const DAYS = [...Array(30).keys()].map((i) => new Date(Date.UTC(2026, 10, 3 + i)).toISOString().slice(0, 10));
const HR = DAYS.map((_, i) => 54 - i * 0.05 + Math.sin(i / 3) * 1.5);

export default function Gallery() {
  const [range, setRange] = useState(30);
  const [chip, setChip] = useState("run");
  const [day, setDay] = useState(DAYS[10]);
  return (
    <>
      <SectionTitle>Components</SectionTitle>
      <Card raised title="Card, tiles and hero">
        <Hero label="Resting heart rate" value="52" unit="bpm" />
        <Tiles><Tile label="HRV" value="58" unit="ms" sub={<><b>+4</b> vs your normal</>} /><Tile label="Sleep" value="7:12" sub="Score 82" /></Tiles>
      </Card>
      <Card title="Dial, board, metric">
        <div class="on-field" style={{ padding: "16px" }}><Dial value={80} zones={[40, 70]} label="Score 80 out of 100"><b>80</b></Dial></div>
        <p />
        <Board label="A week" days={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => ({ key: name, name, today: i === 2, total: i % 3 ? 45 + i * 10 : 0, label: name, blocks: i % 3 ? [{ type: ["running", "lap_swimming", "strength_training"][i % 3], minutes: 45 + i * 10, done: i < 3 }] : [] }))} />
        <Metric title="HRV" value="58" unit="ms" note="In range, usual 44 to 66 ms" />
      </Card>
      <Card title="Controls">
        <Segmented label="Range" value={range} onChange={setRange} options={[{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }]} />
        <ChipRow label="Activity type">{["run", "swim", "bike"].map((k) => <Chip key={k} active={chip === k} onClick={() => setChip(k)}>{k}</Chip>)}</ChipRow>
        <DayPicker dates={DAYS} value={day} onChange={setDay}>{day}</DayPicker>
        <p class="note"><Button onClick={() => openSheet("A sheet", () => <p>Focus is trapped here. Escape closes it.</p>)}>Open sheet</Button></p>
      </Card>
      <Card title="Status, meter, rows">
        <StatusDot level="good">Good</StatusDot> <Status value="UNBALANCED" /> <StatusDot level="critical" big>Overreaching</StatusDot>
        <Meter value={0.62} color="--s1" label="Load" />
        <StackBar parts={[{ label: "Deep", value: 90, color: "--s1" }, { label: "REM", value: 110, color: "--s3" }, { label: "Light", value: 240, color: "--s4" }]} format={(v) => `${v} min`} />
        <Rows items={[{ label: "Distance", value: "10.2 km" }, { label: "Pace", value: "5:12 /km" }]} />
        <Banner>A notice strip.</Banner>
        <Empty>An empty state: a small glyph and one short sentence.</Empty>
        <Skeleton h="44px" r="12px" />
      </Card>
      <Card title="Chart"><Chart label="Resting heart rate, last 30 days" dates={DAYS} unit="bpm" digits={1} series={[{ label: "Resting HR", values: HR, color: "--s1" }]} /></Card>
      <Fold id="g-icons" title="Icons" value="14"><div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>{ICON_NAMES.map((n) => <Icon key={n} name={n} />)}<ActivityTile type="running" /><ActivityTile type="lap_swimming" /></div></Fold>
    </>
  );
}
