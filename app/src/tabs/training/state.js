// Tab-local state (kept out of the shared store on purpose): the sport filter of the log and the range of the fitness charts.
import { signal } from "@preact/signals";

export const actFilter = signal("all");
export const fitRange = signal(90);
