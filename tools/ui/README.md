# UI regression snapshots

Proves a change to `app/` did not change anything visible. Needs Node 22 + Playwright (global) and Python 3 with `cryptography`.

- Build first: `npm run build` in `app/`. The tool tests `app/dist` (`--site-src DIR` tests another build).
- `node tools/ui/snapshot.mjs --check` re-renders and compares with `baseline-app/`; PASS/FAIL per snapshot, exit 1 on any difference (~10 s).
- `node tools/ui/snapshot.mjs --record` rewrites `baseline-app/` (local only, git ignores it). Run it ONLY deliberately, when a visible change is intended, and review the diff.
- Other options: `--only TEXT`, `--out DIR` (new renders of failures). `PYTHON=...` picks the interpreter.
- Data is synthetic: `make_fixture.py` (seeded, fixed "today" 2 Dec 2026, Hevy block, with `summary`, no refresh/calendar config) is encrypted into a scratch copy of the build; nothing is written into the repo.
- The browser clock and `Math.random` are fixed, service workers blocked, reduced motion on, Europe/Stockholm, en-GB.
- Dark only: two widths (390/1280), five tabs (today, recovery, training, schedule, strength), each also with every `<details>` open. Each DOM snapshot ends with a layout and computed-style digest, so CSS changes show up too. Tab-specific interaction snapshots are not recorded; the e2e scripts in `app/scripts/` cover interactions.
- PNGs (every tab, phone and desktop) are byte-compared, then allowed +-8/255 per channel (the fixed tab bar's blur jitters by 4).
- Any console error/warning, failed request or request leaving the site fails the run. The baseline depends on fonts and Chromium, so record it on the machine that checks.
