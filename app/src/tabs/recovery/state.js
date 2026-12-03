// Tab-local state (kept out of the shared store on purpose): the selected night and the two chart ranges.
import { signal } from "@preact/signals";

export const recNight = signal(null);
export const bodyRange = signal(30);
export const sleepRange = signal(30);
export const rhythmRange = signal(14);
