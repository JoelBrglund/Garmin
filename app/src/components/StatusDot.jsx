// A status word with a coloured dot. Colour is never the only signal: the word is always shown.
// level: "good" | "warning" | "serious" | "critical" | "" (grey); big = the large Training-status size.
import { humanize } from "../lib/util.js";
import s from "./StatusDot.module.css";

// Garmin quality keys -> level (same table as the old html.js status()).
const QUALITY = { EXCELLENT: "good", GOOD: "good", FAIR: "warning", POOR: "critical",
  BALANCED: "good", UNBALANCED: "warning", LOW: "serious", ONLY_LOW: "serious", POOR_HRV: "critical" };
export const levelOf = (key) => QUALITY[String(key).toUpperCase()] || "";

export function StatusDot({ level = "", big = false, children }) {
  return <span class={`${s.status} ${s[level] || ""} ${big ? s.big : ""}`}>{children}</span>;
}

/** StatusDot from a Garmin quality key ("EXCELLENT" -> green "Excellent"). */
export function Status({ value, text, big }) {
  if (!value) return null;
  return <StatusDot level={levelOf(value)} big={big}>{text ?? humanize(value)}</StatusDot>;
}
