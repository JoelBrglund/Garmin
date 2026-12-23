// Navigation: words only. A bar at the bottom on phones, a row above the content from 900 px (same buttons, CSS decides).
// Four tabs (Strength is hidden, see state/store.js).
import { goTab } from "../services/motion.js";
import { tab, TABS } from "../state/store.js";
import s from "./TabBar.module.css";

export function TabBar() {
  return (
    <nav class={s.tabbar} aria-label="Sections">
      {TABS.map((t) => (
        <button key={t.id} type="button" data-tab={t.id} class={tab.value === t.id ? s.active : ""} aria-current={tab.value === t.id ? "page" : undefined} onClick={() => goTab(t.id)}>{t.label}</button>
      ))}
    </nav>
  );
}
