# Rebuild: the new app in `app/`

The dashboard is a Vite + Preact app in `app/` (own `package.json`). It replaced the old no-build `site/` at the cutover on 2026-12-03
(see "Workflow and cutover" below). Visual design is unchanged from the old site: same dark-only
tokens, fonts and components (see [DESIGN.md](DESIGN.md#visual-foundation-dec-2026-dark-only)).

## Stack and why

| Piece | Choice | Why |
|---|---|---|
| Build | **Vite 8** (`base: "./"`) | Fast, one config, hashed file names, emits plain external `<script type="module">` and one linked stylesheet, so the strict CSP stays. `base: "./"` keeps every URL relative, so it works under `/Garmin/` on GitHub Pages. |
| UI | **Preact 10** + JSX (`@preact/preset-vite`) | 4 kB, React-style components and hooks, no virtual-DOM surprises. Preact 11 exists but is only weeks old; 10.29 is the mature line. |
| State | **`@preact/signals`** (not Context) | One tiny module (`src/state/store.js`) that services (refresh, unlock) can write from outside components, and components re-render by themselves when a signal they read changes. Context needs a provider tree and re-renders everything below it, and non-component code (the refresh poll loop) cannot reach it. Signals are plain module values, so they are also trivial to test with `node:test`. |
| Charts | **uPlot 1.6** in `components/Chart.jsx` | 20 kB, canvas, fast on a phone. The wrapper adds an accessible name and the "Show numbers" table (the canvas is not accessible by itself). More chart kinds are added in that one file. |
| CSS | **CSS Modules** (`*.module.css` next to each component) + two global files | Scoped class names, so a tab can never break another; no runtime cost. Global: `styles/tokens.css` (tokens, fonts) and `styles/base.css` (reset, typography, focus ring, utilities `.muted .small .note .empty .error .sr-only`, tables). |
| Tests | **`node:test`** (no new runner) | Pure logic is tested in Node. The built app is tested in a real browser by `scripts/e2e.mjs` (Playwright, installed globally as for `tools/ui`). |
| Lint | **ESLint 9** (+ `eslint-plugin-react` for JSX usage) | Catches unused variables and typos. Pinned. (ESLint 10 exists but `eslint-plugin-react` does not support it yet.) |
| a11y | **axe-core** inside the Playwright run | Automated WCAG 2 A/AA + best-practice scan of the lock screen, every tab and the component gallery at 390 and 1280 px. |

Every npm dependency is pinned to an exact version (no `^`); `package-lock.json` is committed and CI runs `npm ci --ignore-scripts`.
All versions were at least two weeks old when chosen. No router: five tabs are one signal (`tab`).

Bundle (gzip): about 26 kB app JS + 5.8 kB CSS, +29 kB for uPlot-containing chunk (loaded with the first chart).
`scripts/check-build.mjs` fails the build above 120 kB gzip JavaScript (fonts excluded).

## Folders

```
app/
  index.html            CSP meta, font preload, the only <script> is the module entry
  vite.config.js        Vite + Preact + CSS Modules naming + the two plugins below
  build/                sw-plugin.js (writes dist/sw.js), sw.template.js, dev-data.js (dev server only)
  public/               manifest.webmanifest, icons/, fonts/OFL.txt (copied as they are)
  src/
    main.jsx            styles, service worker, root render, start()
    styles/             tokens.css, base.css (the only global CSS)
    lib/                PURE logic, no DOM at import time, no JSX (see boundaries)
    state/store.js      signals: data, tab, day, night, status, refreshing, sheet, phase ...
    services/           session.js (unlock/lock), refresh.js (refresh button, data branch polling), updates.js (service worker, new-version reload)
    shell/              App, Lock, Header, TabBar (+ .module.css each)
    components/         shared building blocks (see below)
    tabs/               one folder per tab: today/ recovery/ training/ schedule/ strength/ (+ index.jsx router, Gallery.jsx)
  tests/                node:test (pure logic, store, service worker generator, CSP/structure rules)
  scripts/              e2e.mjs, check-build.mjs, dev-fixture.mjs, fixture.mjs
```

### Boundaries (for the people filling in tabs)

- `src/lib/` is pure logic. It never touches the DOM, `window` or `localStorage` at import time and reads the loaded data
  through `lib/state.js` (`DATA`), which `state/store.js#setData` keeps in step. Tests call `setData(fixture)` first.
  Ported unchanged from the old `site/js/` (removed, in git history): `util`, `config`, `schedule`, `schedule-actions`, `today-copy`, `branch`, `crypto`;
  `calendar-sync` lost its DOM card (now `tabs/schedule/CalendarCard.jsx`); `icons` is now data only (`lib/icons.js`, same glyph paths).
- **Not ported (replaced by the Python data layer):** `analysis.js`, `hevy.js`. The planner (`lib/schedule.js`) reads `summary.recovery.verdict.level` and `summary.training` through `planInputs()`; the stub `lib/analysis.js` is gone (see `docs/tabs/schedule.md`).
- `src/components/` knows nothing about Garmin data. Tabs compose components; components never import from `tabs/`.
- `src/services/` hold side effects (network, storage, timers). Components call them; they write signals.
- Imports go downward only: `tabs` and `shell` -> `components`, `services`, `state`, `lib`; `services` -> `state`, `lib`; `lib` -> `lib`.

### Shared components

`Card` (+ `raised`, `SectionTitle`, `Grid2`), `Tiles`/`Tile`/`Hero`, `Chip`/`ChipRow`, `Segmented`, `Button`/`IconButton`,
`Sheet` (`openSheet(title, () => <Body/>)`, focus trap, Escape, focus restore), `Fold` (collapsible card, open state kept by id),
`Meter`/`StackBar`, `StatusDot`/`Status`, `Icon`/`ActivityBadge`/`ActivityTile`, `Chart`, `DayPicker`, `Banner`, `Rows`, `Placeholder`.
Open the app with `#components` after unlocking to see all of them (loaded on demand).

## Rules

**CSS Modules**
- One `Name.module.css` per component, imported as `s` (`class={s.card}`). Camel-case class names (`localsConvention: camelCase` also allows `s["foo-bar"]`).
- No hard-coded colours: use tokens (`var(--surface)`, `--act-*`, `--s1..4`). `tests/shell.test.mjs` fails on a hex colour outside `tokens.css`.
- Keep hover (`@media (hover: hover) and (pointer: fine)`), press feedback, `prefers-reduced-motion`, `prefers-contrast: more`
  and `forced-colors` blocks inside the component's module, as the old `style.css` sections 13 and 14 did.
- Global classes only for the utilities listed above. Style a child of another component through a prop or a wrapper class, never by reaching into its module.
- Every control >= 44 x 44 px; sizes in `rem`; nothing under 0.75rem.
- Dynamic values (`width: 62%`, a token name) go through `style={{ ... }}` (set with the DOM API, allowed by the CSP); never `dangerouslySetInnerHTML` except the fixed glyph markup in `Icon.jsx`. Garmin text is just `{value}` in JSX: Preact escapes it.
- No inline `<script>`, no `style="..."` inside HTML strings (the CSP has no `'unsafe-inline'`: `style-src 'self'`).

**Add a tab:** create `src/tabs/<id>/index.jsx` exporting a component, add it to `VIEWS` in `src/tabs/index.jsx`, and to `TABS` plus an icon in
`state/store.js` and `shell/TabBar.jsx`. Read data with `data.value` (signal) or the pure `lib/` functions; selected day: `day`/`night` signals.

**Add a component:** `src/components/Name.jsx` + `Name.module.css`; add it to `tabs/Gallery.jsx`; run `npm run e2e` (axe runs on the gallery).

**Add a lib module:** pure, no DOM; add `tests/<name>.test.mjs`.

## Commands (from `app/`)

```
npm ci                 # exact versions from package-lock.json
npm run dev            # Vite dev server (no data: shows the lock screen; the dev page has a relaxed CSP for Vite's own scripts)
npm run dev:fixture    # dev server + synthetic encrypted data at /data.enc; passphrase "test passphrase 1234"
                       #   (needs Python 3 with `cryptography`; PYTHON=... to choose the interpreter)
npm test               # node:test (about 2 s)
npm run lint
npm run build          # -> app/dist (+ dist/sw.js)
npm run check          # lint + tests + build + build checks (what CI runs)
npm run e2e            # Playwright against the build; needs `npm run build` first (and PYTHON=... as above)
node ../tools/ui/snapshot.mjs --record   # visual snapshots of app/dist (baseline-app/, local only; --check to compare)
```

## Fonts and icons (third-party files)

- **Body text:** Instrument Sans, variable weight 400 to 700, SIL OFL 1.1, from `@fontsource-variable/instrument-sans` 5.3.0 (latin and latin-ext woff2, 41 kB together, copied into `src/assets/fonts/`, licence `OFL-instrument-sans.txt` beside it). `tokens.css` has the `@font-face` rules and an "Instrument Sans Fallback" (Arial with size-adjust 104.5 % and matching line metrics) so text does not jump on load. Titles and numerals stay Barlow Condensed. Numerals are tabular (`tabular-nums` in `base.css`); `num()` writes a real minus sign (U+2212) and unit strings use a no-break space (U+00A0).
- **Activity icons:** Phosphor Icons 2.1.1 (`@phosphor-icons/core`), fill weight, MIT; licence text in `src/lib/ICONS-LICENSE.md`. Only the SVG paths are copied into `src/lib/icons.js` (no dependency). Mapping: strength barbell, run person-simple-run, treadmill sneaker-move, swim person-simple-swim, bike person-simple-bike, indoorbike bicycle, climbing mountains, walking person-simple-walk, rowing boat, yoga person-simple-tai-chi, generic pulse, heart, clock, warning. Phosphor paths are 256 x 256 and are scaled by a wrapper `<g>`.
- To upgrade either one, `npm pack` it into a scratch folder outside the repo and copy the files again.

## Motion and touch

`lib/motion.js` (pure: count-up text, sheet start transform, swipe and pull detection, tested in `tests/motion.test.mjs`).
`components/CountUp.jsx` counts the Today readings up once per page open. `Sheet.jsx` grows the card from the tapped row (Web Animations,
250 ms). `services/motion.js#goTab` changes tabs inside `document.startViewTransition` where it exists. `DayPicker` listens for horizontal
swipes on its `<main>` (passive; ignores charts, tables and sideways scrollers). `shell/PullToRefresh.jsx` calls `refresh()` after a pull of
80 px at the top. The header title shrinks with a CSS scroll-driven animation. Everything is off under `prefers-reduced-motion`.
Icons and iOS splash images: `python tools/ui/make_icons.py` (Pillow) rewrites `public/icons/` and `public/splash/`; paste its output into the `<link>` list in `index.html` if sizes change.

## Service worker

`build/sw-plugin.js` runs after the bundle is written, lists every file in `dist/` (never `data.enc`) and writes `dist/sw.js` from
`build/sw.template.js` with the cache name `garmin-<10-hex hash of the file contents>`. Same code = same name (data-only runs do not
reload installed apps); any code change = new name, old caches deleted. HTML, the manifest and `data.enc` are network first (with
`cache: "no-cache"`), everything else is cache first from the precache. The new-version flow is unchanged: `services/updates.js`
checks for a new `sw.js` on foreground, refresh and every 30 minutes, and reloads when the new worker takes over and the app is idle.
The old `scripts/stamp_sw.py` is gone. The worker is only registered in production builds.

## Workflow and cutover (done 2026-12-03)

The cutover is done (commit `d578288`, then the cleanup commit that removed the old code). `.github/workflows/update.yml` builds and
publishes `app/dist`: `actions/setup-node` is pinned to a commit (v6.2.0), `npm ci --ignore-scripts`, `npm run check` on push
(otherwise `npm run build`), `data.enc` copied into `app/dist` after the build. The `data` branch push, the Python checks, secrets
handling and the other pinned actions are as before. `fetch/encrypt.py` writes `dist-data/data.enc` (git ignores it; set `DATA_ENC_OUT`
to write somewhere else).

Removed in the cleanup: `site/` (the old no-build dashboard), `tests/js/` (its unit tests; the synthetic fixture moved to
`tests/fixtures/data.json`), `scripts/stamp_sw.py` (the build writes the service worker), `tools/ui/glance-check.mjs` (it tested the old
Fitness "At a glance" tiles with the old `style.css`; the new Training glance tiles are covered by `e2e-training.mjs` and the snapshots),
the old snapshot profile (`tools/ui/snapshot.mjs` now tests `app/dist` only) and `make_fixture.py`'s need for a site folder.

**Rollback:** the old `site/` and the old workflow are in git history, so `git revert d578288` (the cutover commit) restores the old
workflow, which publishes `site/` again. Revert the cleanup commit first so that `site/` exists, and revert the encrypt.py path change
if the old workflow is wanted (it expects `site/data.enc`; `DATA_ENC_OUT=site/data.enc` also works).

## Open items found during the rebuild

- **Shared `Chart` is small.** `components/Chart.jsx` has no dots, bars, flipped axes or legends, so four tabs have their own local uPlot
  wrappers: `today/TrendCharts.jsx`, `recovery/RChart.jsx`, `training/TChart.jsx` and `strength/LiftChart.jsx`. Candidate refactor: grow
  `Chart` until the local wrappers can go.
- **Focus after "Move" in the Schedule row menu lands on the page,** not on the moved row. It should return to the row (or its new place).
- **The old Fitness "Heart rate zones" fold was not ported.** Zones are shown per activity in the activity sheet instead.
- **The `#demo-hevy` preview was dropped** (it showed the Strength tab for owners without Hevy). The Strength tab is tested through the fixture.
- **The owner's real data has never been run through the new `summary`.** Only the synthetic fixture was. If the summary fails or is
  missing (`summary: null`), the tabs fall back to the raw data where they can; check the Actions log for a `summary` error line after the first real run.

## Verified

`npm ci --ignore-scripts && npm run check` green; `npm run e2e` in Chrome at 390 and 1280 px: wrong passphrase rejected, unlock,
all five tabs by click and keyboard (Tab order, Enter/Space), remember/lock/changed-passphrase, refresh against mocked GitHub
(`contents` 200/304/404, workflow dispatch, 401), offline reload through the service worker, axe clean, no console errors or CSP violations,
app served under `/Garmin/`.

## Strength tab is hidden (2026-12-03)

The Strength tab is out of the tab bar on purpose. The code stays in `app/src/tabs/strength/` and in `VIEWS` (`app/src/tabs/index.jsx`). To bring it back: add `{ id: "strength", label: "Strength" }` to `TABS` in `app/src/state/store.js` and `["strength", "Strength"]` to `TABS` in `app/scripts/e2e.mjs`, restore the Hevy-only visibility rule in `TabBar.jsx` if you want it, and run `node scripts/e2e-strength.mjs` (dormant until then).
