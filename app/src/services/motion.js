// The tab change. A View Transition crossfade was tried and removed: it paused rendering until its callback finished and made every switch take seconds.
import { tab } from "../state/store.js";

export function goTab(id) { tab.value = id; }
