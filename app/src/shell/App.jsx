// The app shell: lock screen or (header + notices + tab bar + the active tab + sheet). Tabs live in src/tabs/.
import { useLayoutEffect } from "preact/hooks";
import { Banner } from "../components/Banner.jsx";
import { Sheet } from "../components/Sheet.jsx";
import { fmtDay, latestDate, localToday, relDay } from "../lib/util.js";
import { data, phase, tab } from "../state/store.js";
import { tabHead } from "../tabs/head.js";
import { TabView } from "../tabs/index.jsx";
import { TodaySkeleton } from "../tabs/today/Skeleton.jsx";
import { Header } from "./Header.jsx";
import { Lock } from "./Lock.jsx";
import { PullToRefresh } from "./PullToRefresh.jsx";
import { TabBar } from "./TabBar.jsx";
import s from "./App.module.css";

function Notices() {
  const d = data.value;
  const late = tab.value === "today" && latestDate() < localToday();
  return (
    <section id="warnings" class={`on-field ${s.notices}`} aria-label="Notices">
      {late && <Banner>Garmin has no data for today yet, so this shows {relDay(latestDate()) === "Yesterday" ? "yesterday" : fmtDay(latestDate())}'s data. Open the Garmin Connect app on your phone to sync your watch, then press refresh.</Banner>}
      {d.demo && <Banner>Preview: the lifting data is made up to show how Hevy looks. Your Garmin data is real.</Banner>}
    </section>
  );
}

// The colour of the field sits on <html>: the page background, the tab bar and the browser's own bar follow it.
function useField(field) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.field = field;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(root).getPropertyValue("--field").trim());
  }, [field]);
}

export function App() {
  const head = phase.value === "ready" ? tabHead(tab.value) : null;
  useField(head ? head.field : phase.value === "boot" ? "unknown" : "go");
  if (phase.value === "boot") return <main id="view" class={s.view}><TodaySkeleton /></main>; // decrypting a remembered passphrase takes a moment
  if (phase.value === "locked") return <Lock />;
  return (
    <div id="app" class={s.app}>
      <Header title={head.title} sub={head.sub} />
      <Notices />
      <TabBar />
      <main id="view" class={s.view} data-tab={tab.value}><TabView /></main>
      <Sheet />
      <PullToRefresh />
    </div>
  );
}
