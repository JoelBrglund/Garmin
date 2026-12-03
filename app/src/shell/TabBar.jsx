// Navigation: a bar at the bottom on phones, a sidebar from 900 px (same buttons, CSS decides). Five tabs.
// The Strength tab only shows when the data has Hevy workouts (data.hevy), as before.
import { goTab } from "../services/motion.js";
import { data, tab, TABS } from "../state/store.js";
import s from "./TabBar.module.css";

const ICONS = {
  today: <><circle class="s" cx="12" cy="12" r="8" stroke-width="3.2" stroke-dasharray="39 11.3" stroke-linecap="round" transform="rotate(132 12 12)" /><circle cx="12" cy="12" r="3.1" /></>,
  recovery: <path d="M20.6 14.4A8.9 8.9 0 0 1 9.6 3.4a.8.8 0 0 0-1-1A9.8 9.8 0 1 0 21.6 15.4a.8.8 0 0 0-1-1z" />,
  training: <path class="s" d="M2 12.5L7 12.5L9.5 5.5L14 19L16.5 12.5L22 12.5" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />,
  schedule: <path fill-rule="evenodd" d="M7 2h.4A1.1 1.1 0 0 1 8.5 3.1V4.5h7V3.1A1.1 1.1 0 0 1 16.6 2H17a1.1 1.1 0 0 1 1.1 1.1V4.5H19A2.5 2.5 0 0 1 21.5 7v12A2.5 2.5 0 0 1 19 21.5H5A2.5 2.5 0 0 1 2.5 19V7A2.5 2.5 0 0 1 5 4.5h.9V3.1A1.1 1.1 0 0 1 7 2zM4.8 9.2v9.1c0 .4.3.7.7.7h13c.4 0 .7-.3.7-.7V9.2zM7 11.6h2.6v2.4H7zM10.7 11.6h2.6v2.4h-2.6zM14.4 11.6H17v2.4h-2.6zM7 15.4h2.6v2.2H7z" />,
  strength: <path d="M6.2 6.6h2.6a1 1 0 0 1 1 1v8.8a1 1 0 0 1-1 1H6.2a1 1 0 0 1-1-1V7.6a1 1 0 0 1 1-1zM15.2 6.6h2.6a1 1 0 0 1 1 1v8.8a1 1 0 0 1-1 1h-2.6a1 1 0 0 1-1-1V7.6a1 1 0 0 1 1-1zM2.2 9h1.8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H2.2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM20 9h1.8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H20a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM9 10.9h6v2.2H9z" />,
};

export function TabBar() {
  const hasHevy = !!data.value?.hevy;
  return (
    <nav class={s.tabbar} aria-label="Sections">
      {TABS.map((t) => {
        const on = tab.value === t.id;
        return (
          <button key={t.id} type="button" data-tab={t.id} class={on ? s.active : ""} aria-current={on ? "page" : undefined}
            hidden={t.id === "strength" && !hasHevy} onClick={() => goTab(t.id)}>
            <span class={s.ic}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[t.id]}</svg></span>{t.label}
          </button>
        );
      })}
    </nav>
  );
}
