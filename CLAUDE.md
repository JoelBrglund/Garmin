# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

A personal Garmin dashboard that works on phone and computer, in Chrome or Safari, and can be added to the iPhone home screen as a web app. It should be easy to read without leaving out anything important.

Focus: workouts, sleep, recovery (HRV, resting heart rate) and fitness markers (running efficiency, swim pace/SWOLF, training load, fitness age). Not wanted on the dashboard: Body Battery, stress, intensity minutes, calories, floors (the fetcher still downloads them).

The owner is a beginner: explain unfamiliar technical concepts in plain English.

## How it works

1. `fetch/fetch_garmin.py` downloads data with Garmin's official **Personal API** (`garmin-connect-personal-api-python`; optional Hevy via `fetch_hevy.py`) and writes `data/data.json` (up to 365 days). **It is incremental:** it re-downloads only the last `INCREMENTAL_DAYS` (14) and keeps older data from the last published `data.enc`, with full-download fallbacks ([docs/DESIGN.md](docs/DESIGN.md#incremental-fetch)); `FULL_FETCH=1` forces a full one.
2. The same run adds a derived **`summary`** block (`fetch/summarize.py` and the `calc_*.py` / `verdict.py` modules): every number the dashboard shows that is worked out from raw data (recovery verdict, training status, VO2 max, gym status ...). Python computes it once, with tests; the browser only renders it. If it fails, `summary` is `null` (log: error type only) and the app falls back to raw data where it can. Details: [docs/DATA.md](docs/DATA.md).
3. `fetch/encrypt.py` encrypts the file with a passphrase (gzip, then AES-256-GCM with a PBKDF2 key) into `dist-data/data.enc` (git ignores it; env `DATA_ENC_OUT` changes the path).
4. `app/` (Vite + Preact + signals + CSS Modules + uPlot) builds to `app/dist`; the browser decrypts `data.enc` once the passphrase is entered.
5. `.github/workflows/update.yml` runs steps 1 to 4 every 3 hours (and on push to `main` or manual run) and publishes `app/dist` to GitHub Pages. It also force-pushes `data.enc` alone as one parentless commit to the branch `data` (`contents: write`). The refresh button reads that branch through the GitHub API, so new data shows seconds after the fetch, not after the Pages deploy; if the push fails the app uses the Pages copy.

Live site: https://joelbrglund.github.io/Garmin/ (repo: github.com/JoelBrglund/Garmin, public). Pushing to `main` publishes it (~2 min). Secrets and Pages (source: GitHub Actions) are set up. The old no-build `site/` was removed on 2026-12-03 (git history; rollback in REBUILD.md).

## Docs

[docs/REBUILD.md](docs/REBUILD.md) (architecture, rules, cutover, rollback, open items; read before changing `app/`), [docs/DATA.md](docs/DATA.md) (`data.json` and `summary`), [docs/tabs/](docs/tabs/) (one page per tab), [docs/DESIGN.md](docs/DESIGN.md) (decision log of the OLD site: still good for design tokens, incremental fetch, VO2 max and schedule reasoning; its code names are gone).

## Layout

- `fetch/`: Python pipeline (`fetch_garmin.py`, `fetch_hevy.py`, `summarize.py`, `calc_*.py`, `verdict.py`, `encrypt.py`). `requirements.txt` (Python 3.12+).
- `tests/`: Python tests; `tests/fixtures/` holds the synthetic `data.json` and the frozen `golden_js.json`.
- `tools/ui/`: `make_fixture.py` (synthetic data, `data.enc`), `snapshot.mjs` (visual regression of `app/dist`; baseline gitignored).
- `calendar-bridge/`: Google Apps Script for the calendar sync (`SETUP.md`); not published. `data/`, `dist-data/`: generated, git-ignored.
- `app/` (own `package.json`):
  - `src/lib/`: pure logic (formatting, schedule planner, crypto, data-branch reading); no DOM, `window` or `localStorage` at import time; data through `lib/state.js`. `src/state/store.js`: signals, `src/state/plan.js`: the training plan. `src/services/`: side effects (unlock, refresh polling, service worker).
  - `src/shell/` (App, Lock, Header, TabBar), `src/components/` (shared pieces that know nothing about Garmin data; `#components` after unlock shows a gallery), `src/tabs/<id>/` (one folder per tab; `head.js`: each tab's title and colour), `src/styles/` (`tokens.css`, `base.css`: the only global CSS), `build/` (Vite plugins, `sw-plugin.js`), `public/`, `scripts/` (e2e, build checks).
  - Imports go downward only: `tabs`/`shell` -> `components`, `services`, `state`, `lib`; components never import from tabs; `lib` imports only `lib`.
  - Adding a tab or component: see REBUILD.md.

## Commands

Python (repo root; Windows: `.venv\Scripts\python`):

```
python -m venv .venv && .venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python fetch\fetch_garmin.py
.venv\Scripts\python fetch\encrypt.py
.venv\Scripts\python -m unittest discover -s tests -v
```

pip SSL error on this PC: add `--use-feature=truststore`. Emoji in Python console output fails here: `sys.stdout.reconfigure(encoding="utf-8")`.

App (from `app/`, Node 22; the e2e scripts need Python with `cryptography`: `PYTHON=...` picks the interpreter):

```
npm ci --ignore-scripts       # exact lockfile versions, no install scripts
npm run dev:fixture           # dev server with synthetic data at /data.enc; passphrase "test passphrase 1234"
npm run check                 # lint + unit tests + build + build checks (what CI runs on push)
npm run build                 # -> app/dist (with dist/sw.js)
npm run e2e                   # Playwright against the build (run npm run build first)
node scripts/e2e-today.mjs    # also e2e-recovery, e2e-training, e2e-schedule, e2e-strength
```

Playwright is installed globally; decryption only works on `localhost` or `https`. Stop a test server by its command line, never by killing every `python`/`node` process.

## Testing changes

- **Python tests** (`tests/`, `unittest`, about 2 s, no network, no real data or key): encryption, incremental merge, retries, a full `main()` on a fake Garmin client, the summary (`golden_js.json` is frozen). Add a test when you change these.
- **App unit tests** (`app/tests/`, `node:test`): `lib/` logic, tab models, store, service-worker generator, structure rules (`shell.test.mjs`: strict CSP, no hex colours outside `tokens.css`). Synthetic data `app/tests/fixtures/data.json` (from `make_fixture.py`), frozen clock. If a golden value fails after a deliberate change, check the new number is intended, then update it.
- **e2e** (`app/scripts/e2e*.mjs`, Playwright, 390 and 1280 px): unlock, tabs by click and keyboard, refresh against a mocked GitHub, offline reload, axe-core, no console or CSP errors; per-tab scripts check each tab and its data variants.
- **UI snapshots:** build the app, then `node tools/ui/snapshot.mjs --check` (tests `app/dist`; `--record` only after a deliberate visual change; the baseline is local only, so run `--record` once on a fresh checkout).
- After bigger UI changes also check: no sideways scroll from 320 to 1280 px and at 200 % text, reduced motion, forced colors.
- Real data with a throwaway passphrase: fetch, then `DASHBOARD_PASSPHRASE="test passphrase 1234" DATA_ENC_OUT=<scratch>/data.enc python fetch/encrypt.py`, copy `app/dist` to a scratch folder with that `data.enc`, serve it. Never leave `data.enc` in the repo.

## Design rules (keep to these when changing the UI)

Redesigned on 2026-12-23: **one colour field per tab, facts on a light page.** Light only: no dark theme or toggle (no `prefers-color-scheme`, no `data-theme`). Tokens and font: `app/src/styles/tokens.css`; reasons: [docs/DESIGN.md](docs/DESIGN.md#visual-foundation); mockups: `docs/redesign/redesign.html`.

- **The field** (`Field.jsx`) is the coloured top of a tab and answers its question with one large thing: Today a dial, Recovery the night, Training the load, Schedule the week. Its colour is `data-field` on `<html>` (set in `App.jsx` from `tabs/head.js`): green, brown or red after the verdict on Today, indigo, blue, yellow. The class `on-field` redefines the text, status and activity tokens, so components work on both grounds.
- **The page** (`Body` in `Field.jsx`): plain sections, rows with a rule above. No cards, boxes, shadows or glow. White is only for things you can press.
- **Colour for meaning only:** the field, status and activity type. Chart lines are ink with the usual range as a green band. Contrast: text >= 4.5:1, chart and status colours >= 3:1; check any new colour on the page and on the field.
- **Type:** one family, Familjen Grotesk (self-hosted), sentence case, no ALL-CAPS labels. Sizes in `rem`, never below 0.75rem; the largest are capped with `vw`.
- **Icons** (`lib/icons.js`): solid glyphs in a round badge, never emoji. Filled block = done, outlined = planned (`Board.jsx`).
- **Touch and keyboard:** controls >= 44 x 44 px (exception: the 14 night bars on Recovery; the day buttons do the same), `:focus-visible` 3 px ring, `touch-action: manipulation`.
- **Motion** is small: press feedback only without reduced motion, hover only for a fine pointer; handle `prefers-contrast: more`, `forced-colors` and safe-area insets in each module.
- **Hierarchy:** most important first; detail in folds. From 900 px the header and field are a coloured column on the left, navigation and content on the right (`App.module.css`).
- **Charts:** uPlot; each has an accessible name and a "Show numbers" table; colours from tokens.
- **CSS Modules:** one `Name.module.css` per component, imported as `s`; global classes only for the utilities in `base.css`; never reach into another component's module. Dynamic values (`width: 62%`) use `style={{ ... }}` (DOM API, allowed by the strict CSP); never `style="..."` in an HTML string.
- **Text** (labels, sentences from Python, docs): plain verbs, short sentences, meaning in words a beginner knows. No explanations of how a number is calculated. Avoid filler openers, "not X but Y" contrasts, stacked adjectives and em-dash asides; the ai-writing-signs skill checks longer copy.

## Everyday tasks for the owner

- **Install on iPhone:** live site in Safari, Share, Add to Home Screen; enter the passphrase once inside the installed app (own storage).
- **Change the passphrase:** update the `DASHBOARD_PASSPHRASE` secret, then Actions, Update dashboard, Run workflow.
- **Garmin key expired** ("not updating", workflow fails): create a new key in Garmin Connect settings, update the `GARMIN_PERSONAL_API_KEY` secret and `../Garmin API.env`, re-run the workflow.
- **Set up or renew the refresh key** (the refresh button says the key has expired): GitHub, Settings, Developer settings, Fine-grained tokens, Generate new token. Repository: only `JoelBrglund/Garmin`. Permission: **Actions: Read and write**, nothing else. Longest expiry. Save it as the repository secret `DASHBOARD_REFRESH_TOKEN`, then run the workflow.
- **Data missing / shows yesterday:** Garmin only has what the watch has synced. Open the Garmin Connect app, then press refresh.
- **Phone shows an old version:** the installed app keeps its page in memory and Pages caches for 10 minutes. The app re-fetches `sw.js` on foreground, on refresh and every 30 minutes (`services/updates.js`) and reloads when a new service worker takes over and it is idle. `app/build/sw-plugin.js` generates `sw.js` at build time with the cache name `garmin-<hash of the built code files>`: every code release changes it, data-only runs do not. HTML, manifest and `data.enc` load network first. Manual fix: swipe the app away and reopen it (twice if needed).
- GitHub pauses scheduled workflows after 60 days without repo activity; Run workflow re-enables it.

## Secrets and data

- The Git repository is the inner `Garmin/` folder; its parent is not versioned.
- The Garmin API key lives in `../Garmin API.env` (one line, the bare key), outside the repo; never copy, commit or print it. The fetcher reads `GARMIN_PERSONAL_API_KEY` or that file.
- Optional Hevy key (needs Hevy PRO): `../Hevy API.env` locally, secret `HEVY_API_KEY`.
- Repository secrets: `GARMIN_PERSONAL_API_KEY`, `DASHBOARD_PASSPHRASE`, optional `HEVY_API_KEY`, `DASHBOARD_REFRESH_TOKEN`, `GOOGLE_CALENDAR_URL`, `GOOGLE_CALENDAR_SECRET`. The refresh token and calendar bridge details go only inside the encrypted data (`refresh`, `calendar`), never into `data/data.json`; anyone with the passphrase can therefore start or cancel workflow runs, but cannot read secrets or change code.
- Garmin keys expire (30 days to 1 year); then the workflow fails and the dashboard shows "not updating".
- Never commit `data/`, `dist-data/` or unencrypted Garmin data (the repo is public). Cover any new `.env` in `.gitignore` first.
- "Remember on this device" keeps the passphrase in `localStorage`; the lock button forgets it.

## Security hardening (keep these when making changes)

- **Content Security Policy** (`<meta http-equiv="Content-Security-Policy">` in `app/index.html`): everything from the site itself (`style-src 'self'`, no `'unsafe-inline'` or `'unsafe-eval'`), plus `https://api.github.com` (refresh button) and the Google script hosts (calendar sync) in `connect-src`. Add the origin of any new outside resource to the matching directive or the browser silently blocks it. No inline `<script>`, `onclick=` or `style=`; Garmin text is `{value}` in JSX (Preact escapes it); `dangerouslySetInnerHTML` only for the fixed glyph markup in `Icon.jsx`. `shell.test.mjs` and the build check enforce this.
- **Workflow actions are pinned to commit SHAs** with the version as a comment: checkout v5.1.0, setup-python v6.3.0, setup-node v6.2.0, upload-pages-artifact v5.0.0, deploy-pages v5.0.0; runner `ubuntu-24.04`. To upgrade one, get the tag's commit with `git ls-remote https://github.com/actions/<name> refs/tags/<tag>` and replace SHA and comment.
- **Packages are pinned** to exact versions (no `^`), at least two weeks old; `npm ci --ignore-scripts` so no dependency runs install scripts in the job that later holds secrets.
- **Retries:** `with_retries()` in `fetch/fetch_garmin.py` retries HTTP 429, 5xx and network errors 3 times (5/10/20 s) for login and every call; 401/403 fails at once.
- **CI gate:** on push the "Check code" step runs `npm run check` (eslint, unit tests, build, build checks), `python -m compileall -q fetch` and the Python tests. If any fails nothing is published.
- **Encryption:** `ITERATIONS` in `fetch/encrypt.py` (2,000,000 PBKDF2 rounds) is stored in `data.enc`, so the browser follows if it changes.
- Actions logs are public: print counts and error types only, never health data, keys or the passphrase.

**Security checklist** (after bigger changes): (1) key not in code or history (search `git log --all -p` for its start); (2) the live `data.enc` is ciphertext and `/data/data.json` is 404; (3) Network tab shows only `joelbrglund.github.io`, and `api.github.com` after refresh; (4) a private window shows only the lock screen, a wrong passphrase is rejected; (5) the latest Actions log has nothing personal.

## Garmin Personal API notes

- The 24 h bearer token is created from the key on each run. Range limits per request: daily summaries and HRV 180 days, sleep and Body Battery 28 days (the fetcher splits ranges). VO2 max and training status are not provided; `summary` calculates them (method: [docs/DESIGN.md](docs/DESIGN.md#vo2-max)).
