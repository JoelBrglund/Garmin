// Activity and utility icons, drawn by hand as inline SVG (the Content Security Policy allows no icon fonts or
// external files). Pure strings: no DOM, window or storage access.
//
// System (see docs/DESIGN.md "Visual foundation"):
//  - Glyphs are SOLID pictograms on a 24 x 24 grid, filled with `currentColor`. Human figures are skeletons of
//    tapered capsules (thin hands and feet, a broad torso), emitted as plain filled paths; props (belt, rail, wall,
//    flywheel) are filled shapes; water and the pulse line are round-capped strokes in `currentColor`.
//  - `activityIcon(typeKey)` is a BADGE: a rounded square in the activity colour (`--act-*`) with the glyph in the
//    near-black `--ink` on top (>= 7:1 on every activity colour). It is self-contained, so it works in a list row, a
//    chip, a heading or a sheet title without extra CSS; size it with CSS width/height (the `.icon` class).
//  - `icon(name)` is the bare glyph (inherits the text colour): hearts, clocks, warnings and glyph-only uses.
//  - No hard-coded colours here; the tile colour is a `var(--act-*)` reference, the glyph colour comes from CSS.

import { actColorVar } from "./util.js";

const GLYPHS = {
  strength: '<path d="M6.2 6.6h2.6a1 1 0 0 1 1 1v8.8a1 1 0 0 1-1 1H6.2a1 1 0 0 1-1-1V7.6a1 1 0 0 1 1-1zM15.2 6.6h2.6a1 1 0 0 1 1 1v8.8a1 1 0 0 1-1 1h-2.6a1 1 0 0 1-1-1V7.6a1 1 0 0 1 1-1zM2.2 9h1.8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H2.2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM20 9h1.8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H20a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM9 10.9h6v2.2H9z"/>',
  run: '<path d="M13.5 3.9a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0ZM11.12 6.72L8.88 11.49A1.9 1.9 0 0 0 12.18 13.36L15.11 8.98A2.3 2.3 0 1 0 11.12 6.72ZM12.44 9.19L15.96 11.28A1.25 1.25 0 0 0 17.36 9.21L14.11 6.71A1.5 1.5 0 1 0 12.44 9.19ZM17.45 11.12L19.95 8.81A1.1 1.1 0 0 0 18.53 7.13L15.84 9.21A1.25 1.25 0 1 0 17.45 11.12ZM12.37 6.7L9.36 7.83A1.25 1.25 0 0 0 10.05 10.22L13.21 9.57A1.5 1.5 0 1 0 12.37 6.7ZM8.85 8.19L6.37 11.08A1.1 1.1 0 0 0 7.98 12.58L10.68 9.89A1.25 1.25 0 1 0 8.85 8.19ZM10.2 14.36L14.88 15.27A1.7 1.7 0 0 0 15.8 12.01L11.34 10.33A2.1 2.1 0 1 0 10.2 14.36ZM13.61 13L11.54 18.53A1.35 1.35 0 0 0 14 19.62L16.71 14.38A1.7 1.7 0 1 0 13.61 13ZM12.5 20.32L15.35 20.97A1.1 1.1 0 0 0 16.02 18.89L13.32 17.75A1.35 1.35 0 1 0 12.5 20.32ZM8.79 11.23L6.14 15.74A1.7 1.7 0 0 0 8.92 17.68L12.23 13.63A2.1 2.1 0 1 0 8.79 11.23ZM6.64 15.2L2.66 17.93A1.3 1.3 0 0 0 3.95 20.18L8.32 18.14A1.7 1.7 0 1 0 6.64 15.2Z"/>',
  treadmill: '<g transform="translate(-0.4 0) scale(.76)"><path d="M13.5 3.9a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0ZM11.12 6.72L8.88 11.49A1.9 1.9 0 0 0 12.18 13.36L15.11 8.98A2.3 2.3 0 1 0 11.12 6.72ZM12.44 9.19L15.96 11.28A1.25 1.25 0 0 0 17.36 9.21L14.11 6.71A1.5 1.5 0 1 0 12.44 9.19ZM17.45 11.12L19.95 8.81A1.1 1.1 0 0 0 18.53 7.13L15.84 9.21A1.25 1.25 0 1 0 17.45 11.12ZM12.37 6.7L9.36 7.83A1.25 1.25 0 0 0 10.05 10.22L13.21 9.57A1.5 1.5 0 1 0 12.37 6.7ZM8.85 8.19L6.37 11.08A1.1 1.1 0 0 0 7.98 12.58L10.68 9.89A1.25 1.25 0 1 0 8.85 8.19ZM10.2 14.36L14.88 15.27A1.7 1.7 0 0 0 15.8 12.01L11.34 10.33A2.1 2.1 0 1 0 10.2 14.36ZM13.61 13L11.54 18.53A1.35 1.35 0 0 0 14 19.62L16.71 14.38A1.7 1.7 0 1 0 13.61 13ZM12.5 20.32L15.35 20.97A1.1 1.1 0 0 0 16.02 18.89L13.32 17.75A1.35 1.35 0 1 0 12.5 20.32ZM8.79 11.23L6.14 15.74A1.7 1.7 0 0 0 8.92 17.68L12.23 13.63A2.1 2.1 0 1 0 8.79 11.23ZM6.64 15.2L2.66 17.93A1.3 1.3 0 0 0 3.95 20.18L8.32 18.14A1.7 1.7 0 1 0 6.64 15.2Z"/></g><path d="M3.2 22L16.8 22A1.2 1.2 0 0 0 16.8 19.6L3.2 19.6A1.2 1.2 0 1 0 3.2 22Z"/><path d="M21.6 20.7L20.7 9.51A1.1 1.1 0 0 0 18.5 9.67L19.2 20.87A1.2 1.2 0 1 0 21.6 20.7ZM19.6 8.5L16.6 8.5A1.1 1.1 0 0 0 16.6 10.7L19.6 10.7A1.1 1.1 0 1 0 19.6 8.5Z"/>',
  swim: '<path d="M16.4 9.4a2 2 0 1 0 4 0a2 2 0 1 0 -4 0ZM14.05 9.88L8.13 11.57A1.7 1.7 0 0 0 8.91 14.87L14.96 13.77A2 2 0 1 0 14.05 9.88ZM8.79 11.71L3.12 11.01A1 1 0 0 0 2.71 12.96L8.16 14.63A1.5 1.5 0 1 0 8.79 11.71ZM8.05 11.81L2.83 13.87A1 1 0 0 0 3.4 15.78L8.9 14.67A1.5 1.5 0 1 0 8.05 11.81ZM15.74 10.39L14.35 5.85A1.2 1.2 0 0 0 12.03 6.45L13.03 11.1A1.4 1.4 0 1 0 15.74 10.39ZM13.91 7.17L17.39 4.61A1 1 0 0 0 16.28 2.94L12.58 5.17A1.2 1.2 0 1 0 13.91 7.17Z"/><path d="M1.5 18.6L3.5 17.4L6 18.6L8.5 17.4L11 18.6L13.5 17.4L16 18.6L18.5 17.4L21 18.6L22.5 17.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  bike: '<path d="M13.5 3.2a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0ZM10.3 9.87L14.8 7.45A2.1 2.1 0 1 0 12.66 3.84L8.37 6.6A1.9 1.9 0 0 0 10.3 9.87ZM12.97 6.93L16.75 9.69A1.1 1.1 0 0 0 18.16 8L14.76 4.78A1.4 1.4 0 1 0 12.97 6.93ZM8.42 10.14L12.41 12.39A1.6 1.6 0 0 0 14.21 9.76L10.67 6.85A2 2 0 1 0 8.42 10.14ZM11.65 10.6L10.44 15.3A1.2 1.2 0 0 0 12.7 16.09L14.66 11.65A1.6 1.6 0 1 0 11.65 10.6Z"/><circle cx="5.2" cy="16.2" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="18.8" cy="16.2" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M5.2 16.2L9.2 9.8L17 9.8L18.8 16.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.2 9.8L11.8 16.2L17 9.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  indoorbike: '<path d="M12.5 3.4a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0ZM9.1 9.67L13.6 7.25A2.1 2.1 0 1 0 11.46 3.64L7.17 6.4A1.9 1.9 0 0 0 9.1 9.67ZM11.97 6.73L15.75 9.49A1.1 1.1 0 0 0 17.16 7.8L13.76 4.58A1.4 1.4 0 1 0 11.97 6.73ZM7.2 9.93L11.8 12.59A1.6 1.6 0 0 0 13.6 9.95L9.45 6.64A2 2 0 1 0 7.2 9.93ZM11.03 10.88L10.02 15.76A1.2 1.2 0 0 0 12.32 16.43L14.1 11.77A1.6 1.6 0 1 0 11.03 10.88Z"/><circle cx="17" cy="16.2" r="3.4"/><path d="M5.8 10.6L9.8 10.6A1 1 0 0 0 9.8 8.6L5.8 8.6A1 1 0 1 0 5.8 10.6Z"/><path d="M8 10.4L9.6 20.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.8 16.2L17.4 9.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 10.1L19.6 10.1A1.1 1.1 0 0 0 19.6 7.9L17 7.9A1.1 1.1 0 1 0 17 10.1Z"/><path d="M3.2 21.4L21 21.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  climbing: '<path d="M8.2 4.8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0ZM9.09 7.58L7.47 13.09A1.8 1.8 0 0 0 10.84 14.34L13.2 9.11A2.2 2.2 0 1 0 9.09 7.58ZM12.83 9.06L15.02 5.92A1.25 1.25 0 0 0 13.08 4.36L10.49 7.19A1.5 1.5 0 1 0 12.83 9.06ZM15.04 5.9L16.71 3.42A1.1 1.1 0 0 0 14.95 2.1L13.04 4.4A1.25 1.25 0 1 0 15.04 5.9ZM10.62 9.99L13.92 11.35A1.25 1.25 0 0 0 15.04 9.12L11.96 7.31A1.5 1.5 0 1 0 10.62 9.99ZM13.37 10.91L14.7 12.83A1.1 1.1 0 0 0 16.58 11.7L15.51 9.63A1.25 1.25 0 1 0 13.37 10.91ZM8.55 15.49L12.68 16.91A1.6 1.6 0 0 0 13.99 14.01L10.18 11.86A2 2 0 1 0 8.55 15.49ZM12.11 16.57L14.78 19.08A1.2 1.2 0 0 0 16.59 17.52L14.52 14.5A1.6 1.6 0 1 0 12.11 16.57ZM7.56 12.46L4.89 16.28A1.6 1.6 0 0 0 7.34 18.33L10.62 15.01A2 2 0 1 0 7.56 12.46ZM5.16 18.42L9.02 21.71A1.2 1.2 0 0 0 10.71 20.02L7.42 16.16A1.6 1.6 0 1 0 5.16 18.42Z"/><rect x="19" y="1.4" width="2.6" height="21.2" rx="1.3"/><circle cx="17.2" cy="2.8" r="1.4"/><circle cx="17" cy="12.2" r="1.4"/><circle cx="17.2" cy="18.6" r="1.4"/>',
  walking: '<path d="M10.5 3.6a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0ZM10.3 7.48L10 12.9A1.8 1.8 0 0 0 13.58 13.3L14.47 7.95A2.1 2.1 0 1 0 10.3 7.48ZM11.49 8.85L13.85 11.93A1.2 1.2 0 0 0 15.82 10.57L13.79 7.27A1.4 1.4 0 1 0 11.49 8.85ZM13.8 11.86L15.32 14.18A1.05 1.05 0 0 0 17.13 13.12L15.87 10.65A1.2 1.2 0 1 0 13.8 11.86ZM11.16 7.07L8.71 9.8A1.2 1.2 0 0 0 10.4 11.49L13.13 9.04A1.4 1.4 0 1 0 11.16 7.07ZM8.49 10.15L7.42 12.81A1.05 1.05 0 0 0 9.33 13.69L10.66 11.16A1.2 1.2 0 1 0 8.49 10.15ZM10.21 14.22L13.21 18.11A1.5 1.5 0 0 0 15.75 16.54L13.6 12.12A2 2 0 1 0 10.21 14.22ZM13.02 17.8L14.45 21.1A1.25 1.25 0 0 0 16.8 20.27L15.85 16.8A1.5 1.5 0 1 0 13.02 17.8ZM15.49 21.84L17.71 22.05A1.05 1.05 0 0 0 18.08 19.99L15.93 19.4A1.25 1.25 0 1 0 15.49 21.84ZM9.97 12.19L8.03 16.59A1.5 1.5 0 0 0 10.62 18.07L13.42 14.17A2 2 0 1 0 9.97 12.19ZM8.11 16.43L6.13 19.76A1.25 1.25 0 0 0 8.18 21.17L10.58 18.13A1.5 1.5 0 1 0 8.11 16.43Z"/>',
  rowing: '<path d="M8.4 4.6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0ZM9.11 8.17L8.41 14.4A1.8 1.8 0 0 0 11.96 14.97L13.25 8.83A2.1 2.1 0 1 0 9.11 8.17ZM10.53 10.05L13.11 12.68A1.25 1.25 0 0 0 15 11.05L12.8 8.1A1.5 1.5 0 1 0 10.53 10.05ZM13.8 13.03L16.23 13.44A1.05 1.05 0 0 0 16.74 11.41L14.4 10.62A1.25 1.25 0 1 0 13.8 13.03ZM10.37 16.49L14.74 16.09A1.5 1.5 0 0 0 14.74 13.11L10.37 12.71A1.9 1.9 0 1 0 10.37 16.49ZM13.34 15.42L14.79 17.65A1.2 1.2 0 0 0 16.93 16.59L16.01 14.08A1.5 1.5 0 1 0 13.34 15.42Z"/><path d="M2.6 4.8L17.8 14.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M17.54 15.41L20.21 18.29A1.9 1.9 0 1 0 22.21 15.2L18.49 13.95A0.9 0.9 0 0 0 17.54 15.41Z"/><path d="M2.4 20.7L16.4 20.7A1.5 1.5 0 0 0 16.4 17.7L2.4 17.7A1.5 1.5 0 1 0 2.4 20.7Z"/><path d="M2 22.6L4.5 21.6L7 22.6L9.5 21.6L12 22.6L14.5 21.6L17 22.6L19.5 21.6L22 22.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  yoga: '<path d="M9.9 4.6a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0ZM9.61 8.6L10.01 13.37A2 2 0 0 0 13.99 13.37L14.39 8.6A2.4 2.4 0 1 0 9.61 8.6ZM11.17 7.55L6.91 10.36A1.25 1.25 0 0 0 8.18 12.51L12.7 10.13A1.5 1.5 0 1 0 11.17 7.55ZM6.4 11.06L5.54 14.1A1.1 1.1 0 0 0 7.63 14.8L8.77 11.85A1.25 1.25 0 1 0 6.4 11.06ZM11.3 10.13L15.82 12.51A1.25 1.25 0 0 0 17.09 10.36L12.83 7.55A1.5 1.5 0 1 0 11.3 10.13ZM15.23 11.85L16.37 14.8A1.1 1.1 0 0 0 18.46 14.1L17.6 11.06A1.25 1.25 0 1 0 15.23 11.85ZM10.93 11.39L3.78 15.62A1.6 1.6 0 0 0 5.24 18.46L12.85 15.12A2.1 2.1 0 1 0 10.93 11.39ZM4.11 18.52L10 20.44A1.3 1.3 0 0 0 10.92 18.01L5.24 15.53A1.6 1.6 0 1 0 4.11 18.52ZM11.15 15.12L18.76 18.46A1.6 1.6 0 0 0 20.22 15.62L13.07 11.39A2.1 2.1 0 1 0 11.15 15.12ZM18.76 15.53L13.08 18.01A1.3 1.3 0 0 0 14 20.44L19.89 18.52A1.6 1.6 0 1 0 18.76 15.53Z"/>',
  generic: '<path d="M2 12.5L7 12.5L9.5 5.5L14 19L16.5 12.5L22 12.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  heart: '<path d="M12 21.2C7 17.6 2.6 13.6 2.6 9a5.2 5.2 0 0 1 9.4-3.1A5.2 5.2 0 0 1 21.4 9c0 4.6-4.4 8.6-9.4 12.2z"/>',
  clock: '<path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM10.9 6.6h2.2v5.1l3.4 2-1.1 1.9-4.5-2.7z"/>',
  warning: '<path d="M12 2.9c.8 0 1.5.4 1.9 1.1l8.1 14c.9 1.5-.2 3.3-1.9 3.3H3.9c-1.7 0-2.8-1.8-1.9-3.3l8.1-14c.4-.7 1.1-1.1 1.9-1.1zM10.8 9v5.4h2.4V9zM12 15.9a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z"/>',
};

const open = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false">';
const GLYPH_SCALE = 0.74; // glyph size inside the badge
const GLYPH_OFFSET = (12 - 12 * GLYPH_SCALE).toFixed(2);

export const ICON_NAMES = Object.freeze(Object.keys(GLYPHS));

/** The bare glyph by name ("heart", "clock", "warning", "run", ...); unknown names give the generic glyph. */
export function icon(name) {
  return open + (GLYPHS[name] || GLYPHS.generic) + "</svg>";
}

/** The icon name for a Garmin activityType.typeKey (same loose matching as the rest of the app). */
export function iconName(typeKey) {
  const t = String(typeKey || "").toLowerCase();
  if (!t || /stair/.test(t)) return "generic";
  if (t === "strength_training") return "strength";
  if (/swim/.test(t)) return "swim";
  if (/treadmill|indoor_run/.test(t)) return "treadmill";
  if (/run|jog/.test(t)) return "run";
  if (/indoor_cycl|indoor_bik|spin|virtual|stationary/.test(t)) return "indoorbike";
  if (/cycl|bik|ride/.test(t)) return "bike";
  if (/climb|bould|mountaineer/.test(t)) return "climbing";
  if (/walk|hik/.test(t)) return "walking";
  if (/rowing/.test(t)) return "rowing";
  if (/yoga|pilates|stretch|breath/.test(t)) return "yoga";
  return "generic";
}

/** The --act-* token for a type, or null for types without an activity colour (one source of truth: actColorVar in util.js). */
export const activityColorVar = actColorVar;

/** The badge for an activity type: activity-coloured rounded square, ink glyph. Types without a colour get the neutral tile. */
export function activityIcon(typeKey) {
  const c = activityColorVar(typeKey) || "--act-other";
  return open.replace('class="icon"', 'class="icon icon-badge"')
    + `<rect width="24" height="24" rx="6.5" style="fill: var(${c})"/>`
    + `<g class="ic-glyph" transform="translate(${GLYPH_OFFSET} ${GLYPH_OFFSET}) scale(${GLYPH_SCALE})">${GLYPHS[iconName(typeKey)]}</g></svg>`;
}

/** Schedule session kinds ("lift-upper", "swim", "climb", ...) as Garmin type keys, so one icon set serves both. */
export const SCHEDULE_TYPE = Object.freeze({
  "lift-upper": "strength_training", "lift-lower": "strength_training",
  swim: "lap_swimming", climb: "indoor_climbing", bike: "indoor_cycling", run: "running", // winter plan: the bike session is indoors
});

/** The badge in a sized wrapper: the Activities list row, Today's plan and other places that want a fixed 44 px (CSS `.act-icon`) tile. */
export function iconTile(typeKey) {
  const c = activityColorVar(typeKey) || "--act-other";
  return `<span class="act-icon" style="--c: var(${c})" aria-hidden="true">${activityIcon(typeKey)}</span>`;
}
