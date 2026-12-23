// What the header shows for each tab: { title, sub, field }. field picks the colour (styles/tokens.css). Reads signals, so the header follows.
import { plan } from "../state/plan.js";
import { data, day } from "../state/store.js";
import { recoveryHead } from "./recovery/model.js";
import { recNight } from "./recovery/state.js";
import { scheduleHead } from "./schedule/model.js";
import { todayHead } from "./today/model.js";
import { trainingHead } from "./training/model.js";

const HEADS = {
  today: () => todayHead(data.value, day.value),
  recovery: () => ({ ...recoveryHead(data.value, recNight.value), field: "recovery" }),
  training: () => ({ ...trainingHead(data.value?.summary), field: "training" }),
  schedule: () => ({ ...scheduleHead(plan.value), field: "schedule" }),
};

export const tabHead = (id) => (HEADS[id] ? HEADS[id]() : { title: "", sub: "", field: "unknown" });
