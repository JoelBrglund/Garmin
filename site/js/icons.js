// Line icons for activities and a few utilities, drawn by hand as inline SVG
// (the Content Security Policy allows no icon fonts or external files).
// 24 x 24 grid, 1.75 stroke, round caps and joins, colour from `currentColor`.
// Pure strings: no DOM, window or storage access.

const open = '<svg class="icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" '
  + 'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
const svg = (body) => open + body + "</svg>";

// A running figure; shared by "run" and "treadmill" (which draws it smaller above a belt).
const RUNNER = '<circle cx="15.5" cy="4.5" r="1.6"/>'
  + '<path d="M13.5 8.5 11 13l3.5 2.5.5 4.5M11 13l-3 1.5-3 3M13.5 8.5l-3 .5-2 3M13.5 8.5l3.5 2 2.5-1"/>';

const ICONS = {
  // barbell with plates; same stroke language as the Strength tab icon
  strength: svg('<path d="M6.5 5v14M17.5 5v14M3 9v6M21 9v6M6.5 12h11"/>'),
  run: svg(RUNNER),
  treadmill: svg('<g transform="translate(2.4 0) scale(.8)" stroke-width="2.2">' + RUNNER + "</g>"
    + '<path d="M3 20.5h18"/><circle cx="4.5" cy="20.5" r=".4"/><circle cx="19.5" cy="20.5" r=".4"/>'),
  swim: svg('<circle cx="17" cy="6.5" r="1.6"/><path d="M4 12.5l5.5-3.5 4 1.5 2-2.5M9.5 9l-3-2.5"/>'
    + '<path d="M3 16c1.5 1.3 3 1.3 4.5 0s3-1.3 4.5 0 3 1.3 4.5 0 3-1.3 4.5 0M3 20c1.5 1.3 3 1.3 4.5 0s3-1.3 4.5 0 3 1.3 4.5 0 3-1.3 4.5 0"/>'),
  bike: svg('<circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/>'
    + '<path d="M5.5 16 9 8.5h6l3.5 7.5M9 8.5 12.5 16l2.5-7.5M7.5 8h3M14 6h2.5"/>'),
  // peak with a summit flag: a climber figure turns into clutter at 20 px
  climbing: svg('<path d="M2.5 20.5 9.5 9l4 6.5 2.5-3.5 5.5 8.5z"/><path d="M9.5 9V3.5l4.5 1.6-4.5 1.9"/>'),
  walking: svg('<circle cx="12.5" cy="4.5" r="1.6"/><path d="M12.5 8v6l-3 6.5M12.5 14l3.5 6.5M12.5 8.5 9 12M12.5 8.5l3 3.5"/>'),
  rowing: svg('<circle cx="10" cy="5" r="1.6"/><path d="M10 8l.5 5.5h4.5M10 9.5l5.5 2M5 6.5l15 7M3 16.5h18l-3 3.5H6z"/>'
    + '<path d="M3 23c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" transform="translate(0 -1.5)"/>'),
  yoga: svg('<circle cx="12" cy="5" r="1.6"/><path d="M12 8v5M12 9.5 7.5 12M12 9.5l4.5 2.5M12 13l-5.5 4.5H12l5.5 0L12 13"/>'),
  // fallback: a pulse line (also the Activities tab icon)
  generic: svg('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
};

export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

/** A utility or activity icon by name ("heart", "clock", "run", ...); unknown names give the generic icon. */
export function icon(name) {
  return ICONS[name] || ICONS.generic;
}

/** The icon name for a Garmin activityType.typeKey (same loose matching as the rest of the app). */
export function iconName(typeKey) {
  const t = String(typeKey || "").toLowerCase();
  if (!t || /stair/.test(t)) return "generic";
  if (t === "strength_training") return "strength";
  if (/swim/.test(t)) return "swim";
  if (/treadmill|indoor_run/.test(t)) return "treadmill";
  if (/run|jog/.test(t)) return "run";
  if (/cycl|bik|ride/.test(t)) return "bike";
  if (/climb|bould|mountaineer/.test(t)) return "climbing";
  if (/walk|hik/.test(t)) return "walking";
  if (/rowing/.test(t)) return "rowing";
  if (/yoga|pilates|stretch|breath/.test(t)) return "yoga";
  return "generic";
}

/** Inline SVG for an activity type. */
export function activityIcon(typeKey) {
  return ICONS[iconName(typeKey)];
}

/** The --act-* token for a type, or null for types without an activity colour (same rules as actColorVar in the app). */
export function activityColorVar(typeKey) {
  const t = String(typeKey || "").toLowerCase();
  if (/stair/.test(t)) return null;
  return /swim/.test(t) ? "--act-swim" : /run/.test(t) ? "--act-run" : /cycl|bik|ride/.test(t) ? "--act-bike"
    : t === "strength_training" ? "--act-strength" : /walk|hik/.test(t) ? "--act-walk" : /climb|bould/.test(t) ? "--act-climb" : null;
}

/** Schedule session kinds ("lift-upper", "swim", "climb", ...) as Garmin type keys, so one icon set serves both. */
export const SCHEDULE_TYPE = Object.freeze({
  "lift-upper": "strength_training", "lift-lower": "strength_training",
  swim: "lap_swimming", climb: "indoor_climbing", bike: "cycling", run: "running",
});

/**
 * The tinted rounded square used in the Activities list (class "act-icon": tint of --c, icon in the
 * ordinary text colour, which keeps >= 9:1 contrast whatever the activity colour is).
 * Types without an activity colour get a neutral tint.
 */
export function iconTile(typeKey) {
  const c = activityColorVar(typeKey) || "--muted";
  return `<span class="act-icon" style="--c: var(${c})" aria-hidden="true">${activityIcon(typeKey)}</span>`;
}
