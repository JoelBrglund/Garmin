# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A personal Garmin dashboard that works on phone and computer, in Chrome or Safari, and can be added to the iPhone home screen as a web app. It should be easy to read without leaving out anything important.

Focus: workouts, sleep, recovery (HRV, resting heart rate) and markers of fitness improvement (running efficiency, swim pace/SWOLF, training load, fitness age). The owner does not want Body Battery, stress, intensity minutes, calories or floors on the dashboard (the fetcher still downloads them).

The owner is a beginner: explain unfamiliar technical concepts in plain English when they matter.

## How it works

1. `fetch/fetch_garmin.py` downloads data with Garmin's official **Personal API** (`garmin-connect-personal-api-python`) and writes `data/data.json` (up to 365 days). **It is incremental:** normally it re-downloads only the last `INCREMENTAL_DAYS` (14) and keeps older data from the last published `data.enc`; it falls back to a full download in several cases (details in [docs/DESIGN.md](docs/DESIGN.md#incremental-fetch)). The log says which mode ran; `FULL_FETCH=1` forces a full one.
2. `fetch/encrypt.py` encrypts that file with a passphrase (gzip, then AES-256-GCM with a PBKDF2 key) into `site/data.enc`.
3. `site/` is a static web app with no build step and no libraries (plain HTML/CSS/JS, charts are hand-drawn SVG in `app.js`). The browser decrypts `data.enc` after the passphrase is entered.
4. `.github/workflows/update.yml` runs steps 1–2 every 3 hours (and on push/manual run) and publishes `site/` to GitHub Pages.
   After encrypting, the workflow also force-pushes `site/data.enc` alone as a single parentless commit to the branch `data` (needs `permissions: contents: write`). The refresh button reads that branch through the GitHub API, so new data shows up seconds after the fetch instead of after the Pages deploy. The first run after this change creates the branch. If the push fails or the branch is missing, the app falls back to the Pages copy.

Live site: https://joelbrglund.github.io/Garmin/ (repo: github.com/JoelBrglund/Garmin, public). Pushing to `main` rebuilds and publishes it automatically (~2 min). Secrets and Pages (source: GitHub Actions) are already set up.
## Design system rules (keep to this when changing the UI)

Dark only: there is no light theme and no theme toggle (do not add `prefers-color-scheme` or `data-theme`). Everything lives in `site/style.css` (tokens, fonts, base, components, layout); the design plan, token table, contrast numbers, component cheat-sheet and icon rules are in [docs/DESIGN.md](docs/DESIGN.md#visual-foundation-dec-2026-dark-only).

- **Look:** true-black page; depth = surface lightness (`--page` < `--surface` < `--surface-2` < `--surface-3`) plus hairlines (`--line`), never shadows. A `.card` is a flush section with a hairline above it; only objects are filled (`.card.raised`, readiness, today's plan; at most one or two per screen) and only tappable tiles. Tiles are flat figures separated by space. No ALL-CAPS tracked labels, no middle-dot meta chains of more than needed, no `›` appended to links.
- **Colour only for meaning.** Chrome is chalk (`--text`, `--accent #f3f3f0`) and grey; hue is for data, status and activity type. Contrast is a rule: text >= 4.5:1, chart/status colours >= 3:1 on their surface (table in DESIGN.md); check any new colour (series colours with the dataviz validator, `--mode dark`).
- **Type:** Barlow Condensed (self-hosted in `site/fonts/`, OFL, listed in `sw.js` SHELL) for titles, section headers, status words and every big numeral (`--font-num`, tabular); system font for text. Sizes in `rem` (follows the iPhone text size), never below 0.75rem.
- **Icons** (`js/icons.js`): solid pictograms filled with `currentColor`, no hard-coded colours, never emoji. `activityIcon(typeKey)` is a self-contained badge (activity-colour tile + `--ink` glyph, size it with CSS); `iconTile()` wraps it for 44 px rows; `icon(name)` is the bare glyph (heart, clock, warning). Check new icons at 20 to 64 px. A global `svg { display: block }` exists, so an icon inside text needs `.with-icon`.
- **Touch + keyboard:** every control >= 44 x 44 px, `:focus-visible` 3 px chalk ring, `touch-action: manipulation`.
- **Motion** is small: press feedback only inside `prefers-reduced-motion: no-preference`, hover only for a fine pointer; the readiness ring sweep is the one orchestrated moment. Also handle `prefers-contrast: more`, `forced-colors`, safe-area insets.
- **Hierarchy:** most important first (Readiness hero, today's plan card, then Recovery, Workouts, Training, Trends); secondary detail in `<details>`. Section headers: `sectionTitle()`.
- **Wide Schedule:** a two-column grid from 1100 px (capped at 760 px between 900 and 1099 px). Tab bar (phones) becomes a sidebar at 900 px.
- **Charts:** hand-drawn SVG with `aria-label` and a "Show numbers" table; colours from CSS tokens.
- **Security rules for the UI:** CSP in `site/index.html` (add the origin of any outside resource to the matching directive; fonts are `'self'`); keep JavaScript in `.js` files (no inline `<script>` or `onclick=`); Garmin text goes through `h`/`esc()`.
- After bigger UI changes re-run an accessibility audit (axe-core, 44 px targets, no sideways scroll from 320 to 1280 px and at 200 % text, keyboard, reduced motion, forced colors) and `tools/ui` snapshots (dark only).

## Rebuild in progress

A new build-based app (Vite + Preact + uPlot + CSS Modules) is being built in `app/` next to the live `site/`; architecture, rules and commands are in [docs/REBUILD.md](docs/REBUILD.md). The live site and workflow are unchanged until the cutover.

## Where to find details

[docs/DESIGN.md](docs/DESIGN.md) is the decision log (what each feature does and why, with constants and function names):

- Incremental fetch modes and `FULL_REFRESH_DAYS`
- Visual foundation (dark-only look, tokens, components, icons), older design system notes, phone audit, accessibility checking
- Tabs (Today, Sleep, Activities, Fitness), swims, running efficiency, workout details, units
- Refresh button and the watch-sync check
- VO2 max method and calibration (`VO`)
- Schedule tab: plan rules, goals, easy weeks, tempo steps, layout
- Google Calendar sync and the Apps Script bridge
- Activity colours, Readiness (`RD`), Aerobic status, Training status (`TS`), charts
- Hevy / Strength, Gym status and the `#demo-hevy` preview

## Layout

- `tests/` – Python tests; `tests/js/` – JavaScript tests (see Testing changes)
- `fetch/` – Python scripts (`fetch_garmin.py`, optional `fetch_hevy.py`, `encrypt.py`)
- `calendar-bridge/` – Google Apps Script for the calendar sync (`Code.gs`, `SETUP.md`); not published
- `site/` – the dashboard (`index.html`, `app.js`, `calendar-sync.js`, `demo-hevy.js`, `style.css`, `sw.js` offline cache, `manifest.webmanifest`, `icons/`). The JavaScript is native ES modules (no build step): `index.html` loads `app.js` with `<script type="module">`, which only starts `js/main.js`. Rules for the split: modules in the "calculation" group never touch the DOM, `window` or `localStorage` at import time and read the loaded data through `js/state.js`, so they can be unit-tested with Node (call `setData(fixture)` first); no import cycles (shared pieces go to `util.js`/`state.js`; views ask for a redraw through `render()` in `ui.js`, which `main.js` wires to `views/render.js`); tuning constants live together in `config.js`.
  - Calculation: `js/config.js` (all tuning constants: `TS`, `VO`, `RD`, `HV`, `GS`, `SCH`, `TEMPO`, refresh timings), `js/state.js` (`DATA`, `PASS` via `setData`/`setPass`, UI `state`, `byDate`, refresh flags), `js/util.js` (formatting, dates, `avg`/`median`/`judge`, `store`, activity classifiers such as `isSwim`/`actTime`, `esc`), `js/analysis.js` (`vo2Points`/`vo2Summary`, `loadFocus`, `trainingStatus`, `readiness`), `js/hevy.js` (`linkHevy`, `strengthEvents`, `effLoad`, `gymStatus`, `freshness`, lift history), `js/schedule.js` (`buildSchedule`, `scheduleAdherence`, `suggestGoal`, `calendarWanted`, `sessionTitle`, `schedState`), `js/schedule-actions.js` (saving/moving/adding/removing sessions; each save calls the calendar sync), `js/today-copy.js` (plain-English text for the Today tab and header chip: `planLine`, `readinessAction`, `dataIssue`; pure).
  - Page: `js/html.js` (the escaping template tag `h`, `raw()`, `joinHtml`, `setHtml`, and the builders `tile`, `rows`, `gaugeHtml`, `stackBar`, `ringHtml`, `statusBadge`). **HTML is always built with h`...`**: every `${value}` is escaped automatically, nested `h` results and arrays of them are inserted as they are, so never call `esc()` by hand or concatenate HTML strings. `raw()` marks fixed markup you wrote yourself. `setHtml(el, html)` is the only place that assigns `innerHTML` and it rejects plain strings. Do not name a local variable `h`, `js/ui.js` (`$`, `css`, `section`, `dayPicker`, `render` hand-off), `js/charts.js` (SVG `chart`, `chartCard`), `js/icons.js` (the line-icon set, `icon`, `activityIcon`, `iconTile`; pure strings), `js/spark.js` (sparklines for the Fitness "At a glance" tiles; `sparkGeometry` is pure), `js/fold.js` (`foldCard`: collapsible Fitness cards, open state remembered while the page is open; `openFold`), `js/views/` (`today`, `sleep`, `activities` incl. the detail sheet, `fitness`, `schedule`, `strength`, and `render.js` with the tab bar), `calendar-sync.js` (Google Calendar sync and its card).
  - Start-up and updates: `js/main.js` (order in which everything is wired), `js/lock.js` (unlock/lock), `js/crypto.js` (decrypt `data.enc`), `js/prepare.js` (data ready for drawing; loads `demo-hevy.js` only with `#demo-hevy`), `js/refresh.js` (refresh button, watch-sync check), `js/status.js` (the status lines), `js/updates.js` (service-worker registration, new-version reload).
  - Every new `.js` file under `site/` must also be listed in `SHELL` in `site/sw.js` (offline cache). `scripts/stamp_sw.py` hashes every `.js` file under `site/` recursively (plus `style.css`, `index.html`, `manifest.webmanifest`), and the CI "Check code" step syntax-checks every `.js` file under `site/` as an ES module (`node --input-type=module --check`); locally run `find site -name '*.js' -print0 | xargs -0 -n1 sh -c 'node --input-type=module --check < "$0"'`.
  - Function names elsewhere in this file and in `docs/DESIGN.md` that say "in `app.js`" now live in the module listed above.
- `tools/ui/` – UI regression snapshots (`snapshot.mjs`, `make_fixture.py`, `README.md`); see Testing changes. Its `baseline/` is local-only (gitignored): record it first on your own machine.
- `requirements.txt` – Python packages (Python 3.12+ required)
- `data/`, `site/data.enc` – generated, ignored by git

## Commands (Windows, from the repository folder)

```
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python fetch\fetch_garmin.py
.venv\Scripts\python fetch\encrypt.py
.venv\Scripts\python -m http.server 8000 -d site
```

Then open http://localhost:8000. (The browser only allows decryption on `localhost` or `https`.) If pip fails with an SSL certificate error on this PC, add `--use-feature=truststore`.

## Testing changes

- **Unit tests** live in `tests/` (stdlib `unittest`, no extra packages, no network beyond localhost, no real data or key). Run `.venv\Scripts\python -m unittest discover -s tests -v` from the repository folder (about 1 s). They cover encryption, the incremental merge (`merge_days`, `merge_activities`, `full_fetch_reason`), the row builders, retries and a full `main()` run against a fake Garmin client. Run them after any change in `fetch/` and add a test when you change merge, retry or encryption behaviour. The workflow runs them before every publish.
- **JavaScript unit tests** live in `tests/js/` (`node:test` + `node:assert`, no packages; Node 20 or 22). Run `node --test tests/js/*.test.mjs` (about 6 s; use the glob, because `node --test tests/js` fails on Node 22). They pin the pure logic (`util`, `analysis`, `hevy`, `schedule`, `config`), the HTML helper `h` in `html.js`, `icons`, `spark`, `today-copy`, and `shell.test.mjs`, which fails if a site `.js` file is missing from `SHELL` in `sw.js`. `tests/js/helpers.mjs` freezes the clock to 2026-12-02 09:30Z, stubs `localStorage` and loads `tests/js/fixtures/data.json` (the output of `tools/ui/make_fixture.py`, synthetic); `useData()` sets the data like the app does. Several tests are golden values that pin current behaviour: if one fails after a deliberate change, check the new number is intended, then update it. The workflow runs them before every publish. `site/js/package.json` (`{"type":"module"}`) only lets Node treat the `.js` files as modules; it is not cached by the service worker.
- **UI snapshots:** `node tools/ui/snapshot.mjs --check` compares every tab, light/dark and 390/1280 px against `tools/ui/baseline/` (details in `tools/ui/README.md`). After a deliberate visual change run it, review the differences, then `--record` to re-record (only then). The baseline is gitignored, so on a fresh checkout run `--record` once before the first `--check`.
- Test against real data without touching the real passphrase: run the fetcher, then `DASHBOARD_PASSPHRASE="test passphrase 1234" python fetch/encrypt.py`, copy `site/` to a scratch folder, move `data.enc` there, and serve that folder. Don't leave `site/data.enc` in the repo.
- Browser checks use Playwright with the installed Chrome (`p.chromium.launch(channel="chrome")`); it is installed in `.venv` for testing only and is not in `requirements.txt`. Check phone (390 px) and desktop widths, light and dark mode, and that the console shows no errors (including blocked-by-CSP messages).
- Headless `chrome --dump-dom/--screenshot` doesn't wait for the unlock, so use Playwright instead. Node.js and the `gh` CLI are not installed; check workflow runs via the public API (`https://api.github.com/repos/JoelBrglund/Garmin/actions/runs`).
- On this PC, Python output with emoji fails in the console; use `sys.stdout.reconfigure(encoding="utf-8")`.
- Stop a local test server by matching its command line (`http.server <port>`), never by killing all `python.exe` processes.

## Everyday tasks for the owner

- **Install on iPhone:** open the live site in Safari → Share → Add to Home Screen; enter the passphrase once inside the installed app (it has its own storage).
- **Change the passphrase:** update the `DASHBOARD_PASSPHRASE` secret, then Actions → Update dashboard → Run workflow. Use 5–6 random words.
- **Garmin key expired** (dashboard says "not updating", workflow fails): create a new key in Garmin Connect settings, update the `GARMIN_PERSONAL_API_KEY` secret and `../Garmin API.env`, re-run the workflow.
- **Set up or renew the refresh key** (the refresh button says the key has expired): GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token. Repository access: only `JoelBrglund/Garmin`. Permissions: **Actions: Read and write**, nothing else (reading the `data` branch needs no extra permission because the repository is public). Longest expiry allowed. Save it as the repository secret `DASHBOARD_REFRESH_TOKEN`, then Actions → Update dashboard → Run workflow.
- **Today's data missing / dashboard shows yesterday:** Garmin only has data the watch has synced to Garmin Connect (check with the newest heart-rate sample from `get_daily_heart_rate`). If the watch hasn't synced, open the Garmin Connect app on the phone, then press refresh. The Today tab shows a notice in that case, and opens on the latest day that has data (`latestDate()`).
- **Phone shows an old version:** the installed iPhone app keeps its page in memory, and GitHub Pages sends `Cache-Control: max-age=600`. The app therefore checks for a new version whenever it comes to the foreground, on refresh and every 30 min (`checkForUpdate()` re-fetches `sw.js`, which **must change with every code release: `scripts/stamp_sw.py` does this automatically in the workflow, no manual bump needed**), and reloads itself when the new service worker takes over (`reloadWhenIdle()`, waits while a refresh or window is open). The service worker fetches with `cache: "no-cache"` so a reload never serves 10-minute-old files. Manual fix on a phone that predates this: swipe the app away and reopen it (twice if needed).
- GitHub pauses scheduled workflows after 60 days without repo activity; pressing Run workflow re-enables it.

## Secrets and data

- The Git repository is the inner `Garmin/` folder; its parent folder is not under version control.
- The Garmin API key lives in `../Garmin API.env` (one line, the bare key), outside the repo. Never copy it into the repo, commit it, or print it. The fetcher reads it from `GARMIN_PERSONAL_API_KEY` or that file.
- Optional Hevy key: `../Hevy API.env` locally and the repository secret `HEVY_API_KEY` on GitHub (create it at hevy.com/settings?developer; needs Hevy PRO). Never print it or workout details in logs.
- On GitHub the key and the dashboard passphrase are repository secrets: `GARMIN_PERSONAL_API_KEY` and `DASHBOARD_PASSPHRASE`. The optional `DASHBOARD_REFRESH_TOKEN` (GitHub token, Actions read/write on this repo only) is placed inside the encrypted data so the refresh button can start the workflow; anyone with the passphrase can therefore start or cancel workflow runs, but cannot read secrets or change code. It is never written to `data/data.json`.
- Garmin Personal API keys expire (30 days to 1 year, chosen when created in Garmin Connect settings). When it expires the workflow fails and the dashboard shows "not updating"; create a new key and update the secret and the local file.
- Never commit `data/` or any unencrypted Garmin data. The repo is public (needed for free GitHub Pages); only encrypted data is published.
- If an `.env` file is ever added inside the repo, make sure `.gitignore` covers it first.

## Security hardening (keep these when making changes)

- **Content Security Policy** (`<meta http-equiv="Content-Security-Policy">` in `site/index.html`): the page may only load scripts, styles, images and data from its own site, plus `https://api.github.com` for the refresh button. When adding any outside resource (CDN library, web font, external API), add its origin to the matching directive (`script-src`, `style-src`/`font-src`, `connect-src`, `img-src`); otherwise the browser silently blocks it. Keep JavaScript in `.js` files: inline `<script>` blocks and `onclick="..."` attributes are blocked.
- **Workflow actions are pinned to commit SHAs** with the version as a comment. To upgrade one, look up the new tag's commit (`git ls-remote https://github.com/actions/<name> refs/tags/<tag>`) and replace both the SHA and the comment. Pin any newly added action the same way.
- **Actions currently pinned:** checkout v5.1.0, setup-python v6.3.0, upload-pages-artifact v5.0.0, deploy-pages v5.0.0 (all run on Node 24, which GitHub now forces; the old Node 20 versions gave a deprecation warning), and the runner is pinned to `ubuntu-24.04` instead of `ubuntu-latest` so a runner migration can't surprise the build.
- **The fetcher retries temporary Garmin errors** (`with_retries()` in `fetch/fetch_garmin.py`): HTTP 429 and 5xx and network errors are retried up to 3 times with 5/10/20 s waits, for the login and for every data call. A wrong/expired key (401/403) fails immediately. Before this, one temporary Garmin error ended the whole run (e.g. the scheduled run on 13 Nov 11:00 UTC failed 8 s into 'Fetch Garmin data' while a manual run a minute later passed).
- **CI gate:** the workflow's "Check code" step (after "Install Python packages", before the fetch) syntax-checks every `.js` file under `site/` as an ES module (`find site -name '*.js' -print0 | xargs -0 -n1 sh -c 'node --input-type=module --check < "$0"'`), `python -m compileall -q fetch scripts` and, if `tests/` exists, `python -m unittest discover -s tests`. If any check fails nothing is published. It uses no secrets; run the same commands locally before pushing.
- **Service-worker cache name is stamped automatically:** `scripts/stamp_sw.py` (run by the workflow before publishing; locally `python scripts/stamp_sw.py`, or `--check` to only print it) sets `const CACHE` in `site/sw.js` to `garmin-<hash>`. The hash covers the code files only (every `.js` file under `site/` recursively, `style.css`, `index.html`, `manifest.webmanifest`; `sw.js` ignoring its CACHE line), never `data.enc` or the commit SHA, so every code release gets a new name while the 3-hourly data-only runs keep the same one (installed apps do not reload). The value committed in `sw.js` is just a working default.
- **Python packages are pinned** with `==` in `requirements.txt`. Pin new ones too.
- **Encryption strength**: `ITERATIONS` in `fetch/encrypt.py` (2,000,000 PBKDF2 rounds). The value is stored in `data.enc`, so the browser needs no change if it is adjusted.
- Text from Garmin (activity names etc.) must go through the `h` template tag (`site/js/html.js`), which escapes every value automatically; `setHtml()` is the only `innerHTML` writer. `esc()` is used only inside `html.js`.
- GitHub Actions logs are public: scripts may print counts and error types, never health data, the key or the passphrase.
- The remembered passphrase is stored in the browser's `localStorage` ("Remember on this device"); the lock button forgets it.

**Security checklist** (re-run after bigger changes):
1. Key not in code or history: search `git log --all -p` for the start of the key (without printing the key).
2. `https://joelbrglund.github.io/Garmin/data.enc` is ciphertext; `/data/data.json` returns 404.
3. Browser DevTools → Network: every request goes to `joelbrglund.github.io`, or to `api.github.com` after pressing refresh.
4. A private browser window shows only the lock screen; a wrong passphrase is rejected.
5. The latest Actions log contains nothing personal.

## Garmin Personal API notes

- Pull only, read only. Bearer token lasts 24 h and is created from the key on each run.
- Range limits per request: daily summaries/HRV 180 days, sleep and Body Battery 28 days. The fetcher splits ranges.
- VO2 max and training status are not provided by this API.
