# UI regression snapshots

Proves a refactor of `site/` changed nothing visible. Needs Node 22 + Playwright (global) and Python 3 with `cryptography`.

- `node tools/ui/snapshot.mjs --check` re-renders and compares with `baseline/`; PASS/FAIL per snapshot, exit 1 on any difference (~10 s).
- `node tools/ui/snapshot.mjs --record` rewrites `baseline/`. Run it ONLY deliberately, when a visible change is intended, and review the diff.
- Options: `--site-src DIR` (test another copy of the site; `--site-src app/dist` tests the rebuilt Vite app with the "app" profile: its five tabs, baseline in `baseline-app/`, interaction snapshots to be added per tab), `--only TEXT`, `--out DIR` (new renders of failures).
- Data is synthetic: `make_fixture.py` (seeded, fixed "today" 2 Dec 2026, Hevy block, no refresh/calendar config) is encrypted into a scratch copy of `site/`; nothing is written into the repo.
- The browser clock and `Math.random` are fixed, service workers blocked, reduced motion on, Europe/Stockholm, en-GB.
- The app is dark only, so there is one colour scheme x two widths (390/1280): every tab (also with all `<details>` open) and ~35 interaction states. Each DOM snapshot ends with a layout+computed-style digest, so CSS changes show up too.
- PNGs (every tab, phone and desktop) are byte-compared, then allowed +-8/255 per channel (the fixed tab bar's blur jitters by 4).
- Any console error/warning, failed request or request leaving the site fails the run. Baseline was recorded on Linux/Chromium; fonts differ on other machines, so re-record there.
- `node tools/ui/glance-check.mjs` (no baseline, no data) renders 1 to 9 Fitness "At a glance" tiles at 320, 390, 800 and 1280 px with the real `style.css` and fails if the grid has an empty cell or sideways scroll.
