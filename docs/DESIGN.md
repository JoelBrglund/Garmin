# Dashboard decision log

Note: the dashboard code was split from one `app.js` into ES modules under `site/js/` (see the Layout section of `CLAUDE.md`); where an entry below says "in `app.js`", look in the module that `CLAUDE.md` lists for that function.

This is the decision log: the detailed "what and why" for every feature, formula and tuning constant. `CLAUDE.md` holds the working rules (how to build, test, deploy and keep things secure); read this file when you change or need to understand a specific feature.

## Contents

- [Incremental fetch](#incremental-fetch)
- [Visual foundation](#visual-foundation-dec-2026-dark-only): the current look (tokens, type, components, icons); supersedes the older Design system details where they differ
- [Design system details](#design-system-details): older notes, partly superseded
- [Tabs](#tabs): Today, Fitness and bouldering colour (Dec 2026) are subsections
- [Swims use total time](#swims-use-total-time)
- [Running efficiency](#running-efficiency)
- [Workout details](#workout-details)
- [Units and time](#units-and-time)
- [Refresh button and watch-sync check](#refresh-button-and-watch-sync-check)
- [UI preferences](#ui-preferences)
- [VO2 max](#vo2-max)
- [Schedule tab](#schedule-tab)
- [Google Calendar sync](#google-calendar-sync)
- [Activity colours](#activity-colours)
- [Readiness](#readiness-0-100)
- [Aerobic status](#aerobic-status)
- [Hevy / Strength](#hevy--strength)
- [Hevy preview without Hevy](#hevy-preview-without-hevy)
- [Training status](#training-status)
- [Charts](#charts)

## Incremental fetch

Full text of step 1 of "How it works" in `CLAUDE.md`:

`fetch/fetch_garmin.py` downloads data with Garmin's official **Personal API** (`garmin-connect-personal-api-python`) and writes `data/data.json` (up to 365 days). **It is incremental:** it reads the last published `data.enc` from GitHub Pages (decrypted with `DASHBOARD_PASSPHRASE`, or a local `data/data.json` when present), re-downloads only the last `INCREMENTAL_DAYS` (14) from Garmin and keeps older days/activities from the previous data (about 5 Garmin calls instead of 40+). Re-downloaded days are laid over the old rows, so a data type that fails keeps its previous values. It falls back to a **full download** when there is no usable previous data (also a wrong passphrase), the history length changed, the last run is more than 11 days old, the last full download is `FULL_REFRESH_DAYS` (7) days old (safety net for Garmin revisions of old days), or `FULL_FETCH=1` (Run workflow → tick "Download the whole year"). `data.json` stores `fullAt` and `historyDays` for this. Hevy is always fetched in full. The log says which mode ran. Tested with a fake Garmin client (not in the repo).

## Visual foundation (Dec 2026, dark only)

Owner brief: dislikes the activity icons, likes dark mode, wants only dark mode, everything else may change. `site/style.css` was rewritten (tokens, fonts, base, lock, shell, navigation, surfaces, components, charts, sheet, icons, tab-specific, motion, contrast/forced colours) and `site/js/icons.js` replaced.

### Design plan and rejected choices

Subject: a serious athlete's training log (swim, lift, climb, bike) read on a phone, often after a session. Concept: **a log on black, not a stack of cards.** Sections run edge to edge on a true-black page and are separated by space and hairlines; fill is reserved for the few "objects" (readiness ring, today's plan, a sleep score) and for things you can tap. Boldness is spent in two connected places: big condensed numerals (scoreboard feel) and the solid, brightly coloured activity badges, which are the only saturated colour besides data. Everything else is chalk and grey.

Rejected: (1) keeping the iOS grouped cards (`#1c1c1e` rounded box around every block): the "one identical rounded-card kit" tell, and it flattens hierarchy; (2) near-black tinted surfaces with a neon accent (the common dark dashboard): replaced by true black (OLED, merges with the iPhone status bar) and a chalk accent; (3) a blue interface accent: it collided with the swim colour, so the interface colour is chalk (focus ring, "today", selected chip); (4) glow on the readiness ring and a shadow ladder: dropped (one accessory removed); (5) ALL-CAPS tracked section labels: section headers are sentence case in the display face; (6) Big Shoulders Display for numerals: more distinctive but too narrow and awkward `1`/kerning for times like 1:42.7; Barlow Condensed has proper tabular figures and still reads like a pool timing board; (7) stroke-weight uniform stick figures for the icons (style A): looked toy-like; tapered capsule figures (style B: broad torso, thin hands and feet) read as athletes at 20 px and were kept; (8) white glyphs on the tiles: fail 3:1 on yellow, green and teal, so one near-black glyph (`--ink`) is used on every tile (>= 7:1).

### Tokens (all in `:root`, one set, `color-scheme: dark`)

| Group | Tokens |
|---|---|
| Surfaces (lightness = elevation) | `--page #000000` < `--surface #121214` (raised objects) < `--surface-2 #1c1c20` (controls, tappable tiles) < `--surface-3 #2a2a30` (pressed, selected, tooltip); `--sheet #17171a`; `--fill`/`--fill-2` alias surface-2/3; `--bg` = the surface the current block sits on (cards, raised cards and sheets redefine it; chart dots and gauge dots use it) |
| Text | `--text #f3f3f0` (chalk), `--text-2 #cbcbd1`, `--muted #9d9da6`, `--ink #0b0b0d` (text on chalk and on activity tiles) |
| Lines | `--line` (hairline, 12 % white), `--grid` 8 %, `--axis` 40 %, `--track` 14 % |
| Interface colour | `--accent #f3f3f0` (focus ring, today marker, selected chip), `--accent-wash` |
| Chart series | `--s1 #338ced --s2 #e76624 --s3 #00a888 --s4 #d28e05` (dataviz validator, dark: all checks PASS, on `#000` and `#161618`); the previous dark series failed the lightness band |
| Heart-rate zones | `--o1..--o5 #2b5f9e #3f78bf #5a93d6 #7fb0ea #a9cdf7` (ordinal: monotone lightness, one hue; validator PASS) |
| Status | `--good #46d67f --warning #ffb340 --serious #ff8a4c --critical #ff6b66`, text variants `--good-text`, `--critical-text` |
| Activity | `--act-strength #f5c431 --act-run #ff6a5c --act-swim #4a95f2 --act-bike #86e39a --act-climb #d48cf2 --act-walk #29c0c8 --act-other #9d9da6` |
| Type | `--font-ui` (system), `--font-display` / `--font-num` (Barlow Condensed) |
| Shape | `--radius 20`, `--r-hero 24` (raised cards), `--r-tile 14`, `--r-ctl 12`; 4 px grid; `--hover`, `--press` |

Contrast (WCAG ratios, computed): text on page / surface / surface-2 / surface-3: `--text` 18.9 / 16.8 / 15.3 / 12.8; `--text-2` 13.0 / 11.6 / 10.5 / 8.8; `--muted` 7.8 / 7.0 / 6.3 / 5.3; `--good-text` >= 9.2; `--critical-text` >= 6.3; `--ink` on chalk 17.7. Graphics on page / surface / surface-2: series 4.9 to 7.6; zone ramp lightest-step o1 3.2 / 2.9 / 2.6 (ordinal ramp rule: >= 2); status 6.1 to 11.8; activity colours 6.0 to 13.5; ink glyph on each activity tile 6.4 to 12.6 (>= 3 required). The six activity colours are identity colours for badges, not a chart palette: against the categorical validator they fail the lightness band (tiles are deliberately brighter) and the deutan separation of walking/climbing (5.7), which is acceptable because the icon shape and a text label always accompany them (Load by activity has a legend with values).

### Typography

Barlow Condensed 600 and 700 (latin subset woff2, 22 KB each, SIL OFL 1.1; licence text in `site/fonts/OFL.txt`, source @fontsource/barlow-condensed 5.3.0), `font-display: swap`, both preloaded in `index.html`, both in the `SHELL` list of `sw.js` (`tests/js/shell.test.mjs` checks fonts too). It is used for the page title (2.25rem), card titles (1.375rem), section headers (1.625rem), day picker, tab labels, status words, all big numerals (`--font-num`, tabular) and chart end labels. Body text, labels and units stay in the system font (SF on iPhone). Scale in rem: 4.75 hero numeral, 2.5 tile numeral, 2.25 title, 1.625 section, 1.375 card title, 1.25 numerals in rows, 1 body, 0.9375 secondary, 0.875 notes, 0.8125 footnote, 0.75 caption (minimum). Units sit next to numerals in muted system type (`small`). No all-caps labels.

### Layout rules and components (class names stay the same; per-tab work should use these)

- **Section header:** `sectionTitle(view, "Recovery")` (`h2.section-title`): sentence case, display face, space above, no rule.
- **Flush card** (`.card`, or `section.card`): hairline above (`border-top`), no fill, no radius; the first card after a section title, a day picker or at the top of the view has no rule (`--rule: transparent`). Cards inside `.grid2` get two columns from 720 px. Use these for lists, charts, anything that is a section of the log.
- **Raised card** (`.card.raised`, also applied automatically to a card whose first child is `.ready` or `.hero`, to `.card.day.today` and to `.plan-card`): `--surface` fill, hairline outline, radius 24, padding 20. Use at most one or two per screen.
- **Tiles** (`.tiles` > `.tile` with `.label`, `.value`, `.sub`, optional `.gauge`/`.spark`): flat figures, no box; whitespace separates them; two columns on a phone (`minmax(150px)`), a tile with a gauge spans the row. Only tappable tiles (`button.glance-tile`) are filled (`--surface-2`).
- **Hero stat** (`.hero` with `.label`, `.value`): 4.75rem numeral.
- **Readiness ring** (`ringHtml`, `.ready`, `.ring`, `.ring-fg`, `.ready-text`): bold 12 px stroke, status colour via `--ring`, number in the display face; the stroke sweeping to its value on load is the one orchestrated motion; no glow.
- **Gauge** (`gaugeHtml`): normal range band plus a dot.
- **Controls:** `.chip` (pill, selected = chalk fill with ink text), `.seg`/`.seg-btn` (segmented control), `.link-btn` (+ `.quick`), `.btn` (primary chalk button), `.more-btn`, `.icon-btn`, `.daypicker`, `.chip-status` (+ `.missed`, `.done`), `.status` (+ `.good .warning .serious .critical`, `.ts-big`).
- **Rows:** `.rows` > `.row` (label left, value right), `.act` (44 px badge + name/meta/stats), `.sess`, `.past-row`: flush rows divided by hairlines.
- **Disclosure:** `<details><summary>`: chevron row, `.fold` for chart cards (title in the display face, latest value right).
- **Sheet:** `#sheet` / `.sheet-card` (`--sheet` surface, hairline, radius 28, sticky head). **Tooltip:** `.tooltip` on `--surface-3`.
- **Navigation:** bottom tab bar (translucent black, hairline, chalk bar over the active tab, display-face labels that fit six tabs at 320 px), left sidebar from 900 px (active = `--surface-2` with a chalk bar). **Header:** `.topbar` (title, "Updated" line, data chip, refresh and lock buttons).
- **Charts:** hairline grid at 8 %, axis at 40 %, 2.5 px lines, soft area, end label in the display face, dots outlined with `--bg`.
- **Motion:** press feedback (background, small scale) only inside `prefers-reduced-motion: no-preference`; hover only for `(hover: hover) and (pointer: fine)`; the ring sweep, a 0.2 s reveal of opened `<details>` and the sheet rise are the only animations.
- **Accessibility kept:** text >= 4.5:1, graphics >= 3:1, 44 px targets, 3 px chalk `:focus-visible` ring, `scroll-padding-bottom` for the fixed tab bar, `.note .link-btn` wrapping, no sideways scroll 320-1280 px and at 200 % text, forced-colors and `prefers-contrast: more` blocks at the end of the file, safe-area insets, CSP unchanged (fonts come from `'self'`).

### Icon system (`site/js/icons.js`)

- **Glyphs** are solid pictograms on a 24 x 24 grid, filled with `currentColor`. Human figures (run, treadmill, swim, bike, indoor bike, climbing, walking, rowing, yoga) are skeletons of tapered capsules (broad torso, thin hands and feet) emitted as plain filled paths; props (belt, rail, wall and holds, flywheel, boat) are filled shapes; water, bike wheels/frame and the pulse line are round-capped strokes in `currentColor`. Strength is a solid dumbbell. Utility glyphs: heart, clock, warning (solid; the exclamation mark and clock hands are cut-outs).
- **`activityIcon(typeKey)`** returns a **badge**: a rounded square (`rx 6.5`) in the activity colour (`style="fill: var(--act-x)"`) with the glyph at 0.74 scale in `--ink` (`.ic-glyph`). It is self-contained, so it can sit in a row, chip, heading or sheet title; size it with CSS (`.icon` is 1.25rem; `.act-icon` 44 px; chips 1.5rem; sheet title 2rem; schedule sessions 1.75rem). Types without an activity colour (yoga, rowing, stairs, unknown) use the neutral `--act-other` tile.
- **`iconTile(typeKey)`** = the badge in `<span class="act-icon">` (44 px) for list rows and Today's plan. **`icon(name)`** is the bare glyph (inherits text colour; used for heart in stats rows and the warning in notes, coloured by CSS). `iconName()` maps Garmin type keys; indoor cycling and spinning get their own `indoorbike` glyph. `SCHEDULE_TYPE` still maps Schedule kinds to type keys.
- **Rules for new icons:** draw on the 24 grid, fill with `currentColor`, no hard-coded colours (tested), keep the same limb weights as the existing figures, check it at 20, 24, 32, 48 and 64 px on its tile, ink on the tile colour must be >= 3:1 (compute it), and add it to `tests/js/icons.test.mjs`. The figures were generated from joint coordinates (capsule paths) and pasted as static strings; there is no build step.
- Known gap: `actColorVar()` in `util.js` has no colour for rowing and yoga, so they get the neutral tile.

### What was removed

The light theme and every `prefers-color-scheme` / `data-theme` branch, the light `theme-color` meta tags (one `#000000`), `color-scheme: light dark` (now `dark`), the light manifest colours, iOS status bar `default` (now `black`), the shadow variables (`--shadow`, `--shadow-pop`, `--elev-*`), the "Premium layer", "Today tab polish" and "QA fixes" patch sections (merged into the right places), the card box for every block, the tinted session cards, the ring glow, the thin line activity icons and `scrollbar` theming (`color-scheme: dark` makes native controls and scrollbars dark). `tools/ui/snapshot.mjs` renders dark only.

### Charts guard

`chartGeometry()` ignores a transient `clientWidth` below 100 px (headless full-page capture and tab switches briefly report 1 px and gave negative `<rect>` widths).

## Design system details

Older notes. Light mode, the shadows/elevation tiers, the line icons and the "Premium layer" described here were replaced by the Visual foundation above; the rules about contrast, rem type, touch targets, motion and checking still hold.

Researched against Apple's Human Interface Guidelines (layout, typography, color, charting data; iOS 26 tab bar guidance), WCAG 2.2 and web.dev's installed-app guidance. All of it lives in `site/style.css`.

- **Colour only for meaning.** The interface chrome is neutral ink (selected tab/segment/chip = ink, not blue). Hues are reserved for data, status and activity type, so one colour never means two things. The single interface colour is `--accent` (keyboard focus ring, "today" marker).
- **Contrast is a rule, not a taste.** Every text colour >= 4.5:1 and every chart/status colour >= 3:1 on its surface, light and dark. Tokens were validated with a contrast script; the muted text colour is `#6a6a6f` light / `#9a9aa0` dark. If you add a colour, check it. The strength yellow `#f2b705` (owner's choice, Garmin-like) is only used as a bar/tint beside a text label.
- **Surfaces** follow the iOS grouped pattern: page `#f2f2f7` / `#000`, cards `#fff` / `#1c1c1e`, depth from a soft shadow (light) or hairline (dark); radii card 20, tile 16, control 12; 4 px spacing grid. Tiles nested inside a card are flat (`.card .tile`).
- **Type** is in `rem` so the app follows the iPhone text-size setting (`font: -apple-system-body`); scale: 1.75 title, 1.125 card title, 1 body, 0.9375 secondary, 0.8125 footnote, 0.75 caption (never smaller); tabular numbers everywhere.
- **Hierarchy:** the most important thing first. Today opens with the Readiness hero (progress ring, `ringHtml()`), then sections with small headings (`sectionTitle()`): Recovery, Workouts, Training, Trends. Progressive disclosure (`<details>`) for everything secondary. Range values use `gaugeHtml()` (normal range band + dot).
- **Navigation:** bottom tab bar on phones; at >= 900 px the same `<nav>` becomes a left sidebar (CSS only).
- **Touch + keyboard:** every control is >= 44 x 44 px, `:focus-visible` shows a 3 px ring, controls use `touch-action: manipulation` and `user-select: none`.
- **Motion** is small and always disabled by `prefers-reduced-motion`. Also handled: `prefers-contrast: more`, `forced-colors`, safe-area insets, light/dark theme-color metas.
- **Phone audit (Nov 2026):** chart axes must not repeat labels (VO2 charts show .5 steps when the range is small, whole numbers otherwise); tiles inside cards are two across on a phone (`minmax(150px)`) and a tile holding a range gauge spans the full width; the climbing "Mark done" is a check mark on narrow screens.
- The day picker shows a second date line only when its main label has no date in it ("Today", "Yesterday"); `#view` carries `data-tab`. The Schedule is capped at 760 px wide between 900 and 1099 px; from 1100 px it is a two-column grid (day cards in two columns; the plan header, today's card and the disclosures span both).
- **Icons (Dec 2026):** `site/js/icons.js` is one consistent line set (24 x 24 grid, 1.75 stroke, round caps, `currentColor`) that replaced the emoji; `icon(name)` for utilities (heart, clock, warning), `activityIcon(typeKey)` / `iconName()` for activities, `SCHEDULE_TYPE` maps Schedule kinds to Garmin type keys so both use the same icons. `iconTile()` draws the Activities-list and plan-card icon: ink on a 20 % tint of the activity colour. The activity colours themselves fail 3:1/4.5:1 as thin strokes on white, so the colour lives in the tint, not in the line. CSS: global `svg { display: block }`, so an icon next to text needs `display: inline-block` or a `.with-icon` wrapper (see the "Activity icons" block in `style.css`).
- **Premium layer (Dec 2026, end of `style.css`):** three elevation tiers: base (`.card`, `--elev-1`), raised (readiness, hero and Aerobic-status cards and today's Schedule card via `:has()`, `--elev-2`, radius 24) and quiet (tiles nested in a card are flat, `--tile-bg`); in dark mode depth is a lighter surface plus a hairline, not shadows. Big numerals use `--font-num` (`ui-rounded`, falling back to the system font), tabular, with quiet units. The readiness ring is larger and bolder. Press feedback: a background change on `:active`, but scale and transitions only inside `prefers-reduced-motion: no-preference`; hover styles only for `(hover: hover) and (pointer: fine)`, so a touch screen never shows a stuck hover. Also: the six-tab bar fits at 320 px, and segmented controls wrap at large text.
- **Charts:** one soft area fill under single lines, light grid, end-point label, `aria-label` with latest value and range, and a "Show numbers" table (named per chart, keyboard-focusable).
- **Checking changes:** the browser audit used axe-core (WCAG 2.2 AA + best practice) on every tab in light and dark, 44 px targets, no sideways scrolling from 320 px to 1280 px and at 150% / 200% text, keyboard focus and reduced motion. Zero violations at the time of the redesign; re-run something equivalent after bigger UI changes. The Dec 2026 visual pass (icons, Today, Fitness, premium layer) ended with the same kind of QA pass: axe, 44 px targets, overflow from 320 px, keyboard, reduced motion and forced colors. The UI snapshot tool (`tools/ui/`, see `CLAUDE.md` Testing changes) catches unintended visual changes; its baseline is local-only.

## Tabs

Tabs (Today, Sleep, Activities, Fitness, Schedule, and Strength only when Hevy data exists, so five without a Hevy key): **Today** (recovery tiles: HRV, resting HR, sleep, overnight breathing compared with the 30-day baseline; 14-day HRV/RHR charts; that day's workouts or the latest one; this week vs last week), **Sleep**, **Activities**, **Fitness** (RHR and HRV with 7-day averages, running efficiency, swim pace, SWOLF, weekly training load, weight, fitness age, HR zones).

### Today tab (Dec 2026)

Order: Readiness hero, **Today's plan** card, then Recovery, Workouts, Training, Trends.

- **Readiness hero:** the ring colour comes from `ringColor(score)` (set as `--ring-c`) and gets a soft glow (not in forced-colors mode). Next to the label is a one-line action from `readinessAction()` in `js/today-copy.js`: 85+ "Ready for hard training.", 70+ "Ready to train.", 55+ "Take it a little easier.", 40+ "Go easy today.", below that "Rest or keep it very light."
- **Today's plan card** (`planCard()` in `views/today.js`): one tappable card that opens the Schedule tab. It lists today's sessions from `buildSchedule()` (skipped ones hidden, optional ones tagged, done ones ticked) and only shows on today's date. The line under them (`planLine()`): no required session = "Rest day"; all done = "Today's sessions are done."; otherwise by readiness 70+ "Good to go", 55-69 "train as planned and keep it controlled", below 55 "Go easy today" (with a hint to shorten or swap the hard session when a lift, quality swim or tempo bike is still planned). The 55 matches `SCH.lowReadiness` in `config.js`, the level where the planner removes optional extra cardio; change them together.
- **Header data chip** (`js/status.js`) replaces the old full-width banner. When the fetcher reported errors (`DATA.errors`), a small chip such as "Weight not updated" or "3 items not updated" sits after "Updated ...". Tapping it opens one line in `#data-note` ("Weight didn't update. Everything else is current."). `dataIssue()` in `today-copy.js` turns the fetcher's error labels into plain words with a map (`weight`, `sleep`, `hrv` -> HRV, `activities` -> workouts, `daily summaries` -> daily totals, `heart rate (today)` -> today's heart rate, `body battery (today)` -> Body Battery, `hevy` -> Hevy lifts, ...); an unknown label is shown as it is, and more than three become "N items not updated". The chip is hidden when there are no errors.

### Fitness tab (Dec 2026)

Top to bottom: the range chips (30 days, 90 days, 6 months, 1 year), then:

- **At a glance** card: tiles for Running VO2 max, Swim VO2 max, Resting heart rate, Overnight HRV, Weight and Weekly load (a tile is left out when there is no data). Each has the latest value, a short change/average line and a sparkline (`js/spark.js`: tiny line, soft area, end dot, no axes; the 7-day average for heart rate and HRV; screen-reader text "latest X, range A to B"). A tile is a button: tapping it opens and scrolls to its chart below (`openFold()`). The Weekly load tile shows the last-7-days load (including lifting, as on the Aerobic status card) with the 4-week average under it, and a sparkline of the weekly load.
- **Training:** the Aerobic status card (detail, unchanged) and the weekly load chart.
- **Recovery:** resting heart rate and overnight HRV charts.
- **Fitness:** running and swim VO2 max, swim pace and SWOLF.
- **Body:** weight, fitness age, heart rate zones. A section with no cards also drops its heading.
- **Folding cards** (`js/fold.js`): each chart is a `<details class="card fold">` whose summary shows the title and the latest value. Which cards are open is kept while the page is open (changing the range redraws the tab but keeps them as they were); it is not saved across reloads. On the first visit only the weekly load chart is open. Cards sit in two columns from 720 px; from 900 px a last odd card spans the full width.

### Bouldering colour

`actColorVar()` in `js/util.js` matches `climb|bould`, so bouldering gets the climbing purple (before, only "climb" did and bouldering showed no colour). Stair climbing is deliberately excluded (no colour, generic icon). `iconName()` in `icons.js` uses the same loose matching and also catches mountaineering.

## Swims use total time

**Swims use total time including rests** (`elapsedDuration`, via `actTime()` in `app.js`) everywhere: lists, details, weekly totals. Details also show swim time (`movingDuration`) and rest time. Swim pace is Garmin's pace while swimming.

## Running efficiency

**Running efficiency** = metres per heartbeat (`averageSpeed × 60 / averageHR`); rising = fitter.

## Workout details

Workout details end with "All other fields" so no Garmin value is ever hidden; calories, intensity minutes and Body Battery live there.

## Units and time

Units and 12/24 h time follow the Garmin profile (`units`, `timeFormat` in the data). UI text is English.

## Refresh button and watch-sync check

**Refresh button** (`refresh()` in `app.js`): reloads `data.enc`; if nothing is newer and the data is over 10 minutes old, it starts the workflow through the GitHub API (`workflow_dispatch`) and polls every 5 s until new data is published (about 2–3 min, gives up after 8), reporting failures from the run status. It shows a spinning icon and a status line under "Updated…". The GitHub key comes from `DATA.refresh`, which `encrypt.py` adds from the `DASHBOARD_REFRESH_TOKEN` secret. Without that secret the button only reloads the website copy. The installed app also re-checks `data.enc` when reopened after 5+ minutes.

- **Watch-sync check:** the fetcher stores `lastSync` (newest heart-rate reading today/yesterday or workout end = when the watch last delivered data to Garmin). If that is more than 60 min older than the fetch (`SYNC_STALE_MIN`), refresh shows "Garmin's newest data from your watch is from <time> (<age> ago). Open the Garmin Connect app to sync your watch, then press refresh again." (immediately if the data was fetched < 10 min ago, otherwise after the update arrives, as "Updated, but ..."). After that message (`needSync`) the next refresh skips the 10-minute "already up to date" wait and fetches straight away; it clears once the watch data is fresh. Data without `lastSync` behaves as before.

## UI preferences

**UI preferences:** no "estimated"/caveat wording on cards; Readiness components and the fitness/strength signals sit behind `<details>` bubbles ("Show details", "Show fitness signals"); the Activities list shows the latest 7 with the rest behind "Show all".

## VO2 max

**VO2 max** (`vo2Points()`, `vo2Summary()`, `VO` constants; Fitness tab tiles + two charts; both are fitness signals in Aerobic status, swim weight 2, run weight 1). Garmin's API has no VO2 max. **Running** uses Garmin's method: VO2max = 0.2 x speed(m/min) / %HRR + 3.5 (grade-adjusted speed, HR reserve from that day's resting HR and the profile's max HR 194), eligible runs >= 10 min, >= 1 km, 55-95% HRR; `VO.runOffset` -2 matches the watch's 56-57 (the raw readings are not stored; the repo is public). Current = median of the last 6 weeks (long runs > 40 min excluded when enough others exist, because of heart-rate drift); trend = last 4 weeks vs the 4 before, +/-2% flat. **Swimming** cannot give a real VO2 max (swim oxygen cost depends on technique), so "Swim VO2 max" is a trend index: `VO.swimScale` x swim speed / %HRR (swim HR max 181, swims >= 1500 m), scaled so it reads like the running value. Only compared within the same pool length (25 m and 50 m swims read differently); a pool change starts a new comparison. Swims whose SWOLF is > 8% above your usual for that pool (slow, drill/technique-style sessions such as 17 Sep and 10 Oct) are excluded (`VO.swimTechSwolf`); the chart line is a rolling median of 5 swims (3 runs). Known limit: Garmin's API only gives whole-session averages (no laps), so rest-heavy interval sessions read higher than continuous ones; per-length data would need the FIT file download (a bigger change). It replaced the old swim-efficiency and running-efficiency signals/chart (same information, less accurate). To recalibrate: compare the displayed running value with the watch and adjust `VO.runOffset`.

## Schedule tab

**Schedule tab** (`SCH`, `buildSchedule()`, `renderSchedule()` in `app.js`): 7-day plan from the fixed week in `SCH.skeleton` (Mon upper lift, Tue lower lift + swim, Wed climbing, Thu swim, Fri upper lift, Sat free, Sun climbing; edit that object to change the standard week). Fixed durations in `SCH.minutes`: lifts 60 min, climbing 105 min, swims 60 min (the owner swims with a team, so swims are just "Swim" with no prescription; behind the scenes the swim where the legs are fresh, normally Thursday, counts as the harder one for load and warnings, Tuesday's as easy). A goal selector (**Improve / Maintain / Recover**, saved with the rest) sets the load multiplier on the 4-week cardio average (1.10 / 1.00 / 0.70, never more than +15% over last week), the extra-cardio length (35-45 / 30-40 / 20-30 optional), the tempo bike (Improve only) and a lighter-lifts note (Recover). A "Suggested right now" line recommends a goal from readiness and load. Rules: extra cardio only after upper lifts and climbing, 30-45 min and **never above 45**, never after lower lifts, on swim days or on days with a bike/run you added; every eligible day gets a session first (up to a ceiling of 1.15x the 4-week average, 1.05x target for Recover), then sessions are lengthened towards the target; one tempo bike a week >= 2 days from the harder swim; readiness < 55 removes extra cardio for today/tomorrow; **Nov-Apr running is on a treadmill, so at most one easy <= 25 min treadmill run about every 10 days (otherwise bike)**; free days get an optional easy session only when the week is well short and readiness >= 65. **"Add session"** on every day adds any of the six session types (bike and run ask for 30/45/60/90 min, kept in `st.custom`); added or standard sessions can be moved or removed (extra cardio the plan adds can only be skipped). Garmin sessions are matched by date and type (a lift counts as done for any strength session; Garmin cannot tell upper from lower); climbing is ticked by hand. Moves, adds, ticks, skips, durations and the goal are stored in `localStorage` key `garmin-schedule-v1` on that device only (entries older than 14 days are dropped; works with storage blocked, just not saved). Warnings (never blocking, shown under "Worth a look" only when there is one): lower lift the day before the harder swim, two hard sessions in a row and no rest day (the owner asked to drop the arm/back warnings for upper lift + climbing).

- **Scaling over time:** (1) *Easier week* (Improve only): after 3 normal weeks in a row (each >= 85% of the 4-week average; `deloadDue()`, counted from `st.improveSince`, the day Improve was chosen, so switching to Improve never gives an immediate easy week) the next week is ~70% of target with no tempo, 20-30 min optional cardio, no free-day session and lighter lifts; a "Easier week" chip shows by the plan title. After an easy week (planned or not, `easyWeek` in `buildSchedule()`) the target is built from the other three weeks, otherwise the easy week would drag the 4-week average down and Improve would never grow; a near-empty week (< 60% of the others, e.g. time off) is not an easy week and keeps the careful ramp-back. (2) *Harder bike session*: while weekly volume can still grow the weekly bike session is a tempo bike (step 1). When every extra session is at its longest and the target still isn't met (`capped`), the page saves `st.capSince`; from then on the session climbs `TEMPO` steps (tempo 3x8 zone 3 -> threshold 3x10 zone 4 -> intervals 5x4 zone 4-5 -> VO2 intervals 6x3 zone 5) by one step for every 2 hard bike sessions (Garmin training effect >= 3) completed since `capSince` (`hardBikesSince()`); harder steps take the full 45 min, load more per minute (`SCH.tempoLoad`) and never pass the safe ceiling; `capSince` resets on goal change or "Reset", and after two months without a hard bike. Session details (the set and zones) are shown in the session's ⋯ menu. The set is built to fit the session length exactly (`tempoSet()`: warm-up + hard blocks + easy gaps + cool-down = the minutes shown, block length = whatever fits, leftover minutes go to warm-up/cool-down; the text ends with "(N min in total)"), after the owner spotted a 35 min session whose set added up to 41. Simulated 26 weeks with the real planner: easy weeks at 3, 7, 11, ...; 4-week average grows 332 -> ~460; bike steps 1 -> 4 once volume is maxed out.
- **Layout is deliberately compact (owner preference):** no small descriptive text on the page (goal descriptions, suggestion text, zones and tempo details live in the "How the plan is made" bubble; a dot on a goal button marks the suggested goal), each session is one row with a **⋯** button revealing Move / Remove / Skip, climbing has an inline Mark done, **＋ Add** is in each day header and "Last 7 days" is collapsed. A skipped lift or climb gets no "after" cardio; when the planned load lands above the target the "why" line explains it (every extra session starts at its shortest length, so the week can end up to the safe ceiling). On phones (<= 480 px) the climbing "Mark done" button is a check mark so the row stays on one line. "Last 7 days" also lists Garmin swims, bikes and runs that were not standard sessions (e.g. the extra bike after a lift) as done rows (`extra: true` in `scheduleAdherence()`); plan-suggested extras you did not do are not stored, so they are never shown as missed. Missed swims/lifts from the last 3 days offer an "Add on <free day>" catch-up.

## Google Calendar sync

**Google Calendar sync** (`site/calendar-sync.js`, `calendar-bridge/Code.gs`, setup in `calendar-bridge/SETUP.md`): keeps the next 7 days (today..today+6) in Google Calendar as all-day events, **one event per session**, named like the Schedule page with the planned length ("Lower lift 60 min", "Swim 60 min"; `calendarWanted()`, names from `sessionTitle()`; no times; planned minutes are used even after a session is done so the title stays stable), in a separate Google calendar called "Training" (`CALENDAR_NAME` in `Code.gs`, created on first sync with `getOwnedCalendarsByName`/`createCalendar`; `""` = main calendar) so they do not mix with the owner's own calendar. Both were owner requests after first getting one plain "Training" event per day in the main calendar. A session is synced when it is not skipped and not optional (done counts).

- **Why an Apps Script bridge:** the site is static, so it cannot hold long-lived Google tokens, and popup/silent OAuth is unreliable in the installed iPhone app. The owner deploys `Code.gs` once in their own Google account (web app, execute as owner, access Anyone, shared `SECRET`); it uses CalendarApp, so Google handles the OAuth. The page POSTs `{secret, action: "sync"|"ping", from, to, events: [{day, title}]}` (older `days[]` + `title` still accepted by the script) as `text/plain` (a "simple" request, no preflight; Apps Script's 302 hop to script.googleusercontent.com is followed and the answer is readable). The script reconciles under a lock: creates missing events, matches events per day as a multiset of titles (keeps matching ones, deletes outdated/duplicate ones, creates missing ones; a changed session length or move = delete + create), also removes events of ours left in the main calendar by the first version, deletes its events on days no longer wanted (also up to 120 days past the window), **only ever touches all-day events carrying its hidden tag `trainingDashboard=1`** (personal events, even titled "Training", are never read as ours), never touches days before `from`, rejects a wrong or placeholder secret.
- **Event-driven:** `schedSave()` calls `calendarSyncSoon("edit")` (debounced 900 ms, coalesced; in-flight changes re-run after); also on unlock and when the app returns to the foreground (this rolls the window forward on a new day). Idempotency: the last synced signature (`from|day=title,...`) lives in `localStorage` key `garmin-calendar-sync-v1`; an unchanged plan sends nothing, and a failed sync leaves the signature unchanged so it is naturally retried. Failures retry with backoff (5 s, 15 s, 45 s, 2 min, then 5 min) and on the `online` event; a wrong secret or wrong deployment is a fatal message on the card (no retry loop). **A device that has never synced never starts on its own** (it records the plan it first saw as `base` and syncs after its own edit or "Sync now"), so a fresh device cannot overwrite the calendar kept by another one; the plan is device-only, so the calendar mirrors whichever device edited last. Config reaches the page through `DATA.calendar = {url, secret}`, added inside the encrypted data by `encrypt.py::with_refresh_key()` from the secrets `GOOGLE_CALENDAR_URL` / `GOOGLE_CALENDAR_SECRET` (passed in `update.yml`); without them the feature is silent and the card says "Not set up". UI: collapsed "Google Calendar · status" card at the bottom of the Schedule page (Sync now, Test connection). CSP `connect-src` includes `https://script.google.com https://script.googleusercontent.com`. Tested with a sandbox that runs `Code.gs` against mocked CalendarApp/Utilities/LockService and with Playwright against a mocked endpoint; the real Google round trip can only be confirmed after the owner's setup ("Test connection", then "Sync now").

## Activity colours

**Activity colours** (CSS tokens `--act-*`, light and dark): strength yellow, run red, swim blue, bike green (as given by the owner for Garmin), climbing purple and walking teal (chosen, not given). Used by the Schedule, the Activities list icons and the "Load by activity" bar (`actColorVar()`). Change them in `style.css`.

## Readiness (0-100)

**Readiness (0-100)** (`readiness()`, `RD` constants): HRV 30% (3-night avg vs 42-day baseline, z-score), sleep score 25% (3-night avg), resting HR 15% (vs 42-day baseline), recent training 30% (loads decayed with a 1.4-day half-life vs normal daily load; `effLoad()` is the load used per workout). Needs >= 3 of the 4 parts, otherwise "No readiness". Garmin's own Training Readiness is not in the API, so tune `RD` by comparing with the watch. Today tab shows it above Aerobic status.

## Aerobic status

**Aerobic status** counts the load of ALL cardio (every activity that isn't `strength_training`: swimming, running, cycling, walking, rowing, anything new); the Fitness tab shows a "Load by activity" breakdown of the last 28 days. The load tiles show the total including lifting as the large number (cardio-only in small; the ratio and status use cardio-only) (`totalLoad7`, `totalChronic`), which matches Garmin's own acute (7-day sum) and chronic (28-day sum / 4) load within a few points (checked 30 Oct: Garmin 640 / 494 vs 649 / 497). It is the training-status model restricted to non-strength activities (`isStrength()`); lifting is judged separately by Gym status. Estimated, not Garmin's.

## Hevy / Strength

**Hevy / Strength** (optional, needs Hevy PRO; hidden entirely when `data.hevy` is absent). `fetch/fetch_hevy.py` (urllib, no new packages) downloads workouts + exercise templates and keeps only sets, exercise names and muscle groups (notes dropped); `fetch_garmin.py` stores them under `hevy` and a failure becomes a line in `errors`. No key = silently skipped. **The Hevy field names are written from the docs/wrappers and tested only against a fake server: when the first real key exists, run `python fetch/fetch_hevy.py` locally (prints counts only) and check the data before trusting it.** In `app.js`: `linkHevy()` pairs each Hevy workout with the overlapping Garmin strength session (±45 min) so `a.hevy` carries sets next to Garmin's heart rate; unmatched Hevy workouts still count (`strengthEvents()`). Gym load = hard sets × `HV.loadPerSet` (4, an estimate because Garmin under-counts lifting); `effLoad()` takes the larger of Garmin's and Hevy's. `gymStatus()` (`GS` constants; Overreaching needs 2.0× load, higher than cardio because lifting weeks are lumpier) judges load ratio plus a trend from best estimated 1RM (Epley, <= 12 reps) per lift, 28 days vs the 28 before (weight 2) and weekly hard sets. `freshness()` shows which muscle groups were worked hard in the last 2 days (in the Readiness card). Strength tab: gym status, week tiles, muscle balance, per-lift 1RM chart, PRs, and lifting vs HRV/RHR/swim comparison (needs >= 8 sessions per group, else "needs more data").

## Hevy preview without Hevy

**Hevy preview without Hevy:** open the live site with `#demo-hevy` appended (e.g. in Safari). `site/demo-hevy.js` then generates made-up lifts on the dates of the real Garmin strength sessions, labelled "Preview" and "Demo data". It is client-side only and never mixes into real data; it only applies when `data.hevy` is absent.

## Training status

**Training status is an estimate** (`trainingStatus()`, `TS` thresholds, `loadFocus()` in `app.js`), because Garmin's API gives no Training Status or VO2 max. No "Estimated" labels on the dashboard (the owner finds them noisy); they are still estimates internally. Load ratio = last 7 days of `activityTrainingLoad` ÷ (28-day load ÷ 4). Fitness trend is a weighted vote of 28-day vs previous-28-day medians, **led by swimming** (the owner is a swimmer): swim efficiency = metres per minute of moving time per heartbeat on swims ≥ 1500 m (weight 2, needs ≥ 4 swims per window), pool-length-normalised SWOLF, resting HR, HRV, and running efficiency (only with ≥ 6 runs in 8 weeks). Rules in order: No status, Overreaching, Detraining, Recovery, Unproductive, Peaking, Productive, Maintaining. Load focus splits load by HR zones 1–2 / 3–4 and anaerobic training effect (half weight); its target ranges are rough guides. Today tab shows a short card, Fitness tab the detail. Tune `TS` after comparing with the watch.

## Charts

Charts: colors come from CSS tokens in `style.css` (light + dark mode). Single-series charts get an end label; multi-series charts use a legend and the tap/hover tooltip instead. Every chart card has a "Show numbers" table.

## Code structure notes

- **HTML escaping:** `site/js/html.js` has the tag `h` (escapes every `${value}`; nested `h` results and arrays of them pass through), `raw()` for fixed markup, `joinHtml(list, sep)` and `setHtml(el, html)`, the only `innerHTML` assignment (it throws on plain strings). Production code does not call `esc()` outside `html.js`. Never name a local `h`, it shadows the tag.
- **Long functions were split without behaviour change** (checked with the UI snapshots, unit tests and differential runs against the previous code): `buildSchedule` (`schedule.js`: `goalSettings`, `markStandardSessions`, `cardioTarget`, `extraCardioSlots`, `pickTempoDate`, `addShortestExtras`, `lengthenExtras`, `progressBike`, `planWarnings`, `whyText`, ...), `chart` (`charts.js`: geometry, axes, bars, lines, tooltip), `openActivity` (one card builder per section), `trainingStatus` (`analysis.js`: `loadSummary`, `addFitnessSignals`, `fitnessTrend`, `classifyStatus`), `statusDetail`/`renderTrends` (`views/fitness.js`). `tempoSet` is exported for tests.
- **Template whitespace matters:** the UI snapshots compare the DOM byte for byte, so keep the indentation inside moved `h` templates.
- **JS tests:** `tests/js/*.test.mjs`, see CLAUDE.md "Testing changes".
