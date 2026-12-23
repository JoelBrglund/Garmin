// Maps the selected tab to its view. Add a tab: create src/tabs/<id>/index.jsx, add it here and to TABS in state/store.js.
import { lazy, Suspense } from "preact/compat";
import { useEffect } from "preact/hooks";
import { Body, Field } from "../components/Field.jsx";
import { tab } from "../state/store.js";
import { RecoveryTab } from "./recovery/index.jsx";
import { ScheduleTab } from "./schedule/index.jsx";
import { StrengthTab } from "./strength/index.jsx";
import { TodayTab } from "./today/index.jsx";
import { TrainingTab } from "./training/index.jsx";

const Gallery = lazy(() => import("./Gallery.jsx")); // the #components style guide, loaded only when asked for

const VIEWS = { today: TodayTab, recovery: RecoveryTab, training: TrainingTab, schedule: ScheduleTab, strength: () => <><Field /><Body><StrengthTab /></Body></> };

export function TabView() {
  if (location.hash === "#components") return <><Field /><Body><Suspense fallback={null}><Gallery /></Suspense></Body></>;
  const View = VIEWS[tab.value];
  useEffect(() => { window.scrollTo(0, 0); }, [tab.value]);
  return <View />;
}
