// Icons: solid glyphs filled with currentColor (data in lib/icons.js, same paths as the old icons.js).
// Icon = the bare glyph (heart, clock, warning, or an activity glyph by name).
// ActivityBadge = a round activity-coloured badge with the glyph on top; size it with CSS (default 24 px).
// ActivityTile = the badge in a fixed 44 px box (list rows, Today's plan).
import { GLYPHS, GLYPH_OFFSET, GLYPH_SCALE, activityColorVar, iconName } from "../lib/icons.js";
import s from "./Icon.module.css";

const onColor = (color) => (color === "--act-strength" ? "--on-act-strength" : "--on-act"); // yellow needs a dark glyph
const glyph = (name) => ({ __html: GLYPHS[name] || GLYPHS.generic });

export function Icon({ name, class: cls = "" }) {
  return <svg class={`${s.icon} ${cls}`} viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={glyph(name)} />;
}

export function ActivityBadge({ type, class: cls = "" }) {
  const color = activityColorVar(type) || "--act-other";
  return (
    <svg class={`${s.icon} ${s.badge} ${cls}`} viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false" style={{ "--c": `var(${color})`, "--g": `var(${onColor(color)})` }}>
      <rect class={s.tile} width="24" height="24" rx="12" />
      <g class={s.glyph} transform={`translate(${GLYPH_OFFSET} ${GLYPH_OFFSET}) scale(${GLYPH_SCALE})`} dangerouslySetInnerHTML={glyph(iconName(type))} />
    </svg>
  );
}

export function ActivityTile({ type }) {
  return <span class={s.box} aria-hidden="true"><ActivityBadge type={type} /></span>;
}
