# Premium polish plan

Goal: the app should feel designed by a person, not generated. No new features. Nothing here changes the fetched data. Python changes only in the text of `summary` (steps 7 and "Cut explanations").

## What reads as "AI" today

- System body font. Every generated dashboard has it.
- Identical flat sections with hairlines. Same rhythm on every tab.
- Numbers appear instantly. Charts appear instantly. Nothing moves in response to anything.
- Python verdict sentences sometimes contain colons and stacked clauses.
- Four near-copies of the uPlot wrapper, so charts differ in small ways.
- Shared Button is 36 px; Rows and Tiles overflow in narrow raised cards at 200 % text.

## Work, in order

1. **Audit first (about 5 % of usage).** Screenshots of every tab at 390 and 1280 px. Run the UI Design Review (`ui-review`) and design-skills `design-elevation` and `interaction-design` if installed, otherwise `frontend-design` and `design:design-critique`. Output: a ranked fix list. Pick the top items only.
2. **Type.** Pick one self-hosted open-licence text face to pair with Barlow Condensed. Check contrast, `font-display`, size of the files (under 100 KB total), tabular figures for all numerals, proper minus signs and unit spacing.
3. **One shared chart component.** Replace the four wrappers with one (bands, dots, bars, flipped axis, legend, flat or very subtle area fill, draw-in; no gradients, see the hard bans). Keep "Show numbers" tables and accessible names.
4. **Motion with purpose.** Number count-up on Today once per open. Chart draw-in. Sheet opens from the tapped row. View Transitions between tabs where supported. All off under reduced motion.
5. **Touch feel.** Swipe between days, pull to refresh, collapsing large titles. Button 44 px everywhere. Fix Rows and Tiles overflow.
6. **Empty and loading states.** Skeletons shaped like the real content. Small custom SVG for empty states. App icon and iOS splash screens.
7. **Copy pass.** Rewrite Python verdict sentences with the `ai-writing-signs` and `ux-copy` skills. Update `golden_js.json` deliberately.
8. **Verify.** `npm run check`, Python tests, all e2e scripts, snapshot `--record` after reviewing every screenshot by eye, 320 to 1280 px, 200 % text, reduced motion, forced colours.

Skills now available: `ui-design-review:ui-review` and `ui-polish` (step 1 and fixes), `mobile-app-design:ios-review` and `ios-screens` (iPhone feel, step 5), `design-skills:design-elevation`, `interaction-design` and `ux-writing` (steps 4 and 7). The UXKIN servers are blocked by the network proxy, so `ui-compare` uses platform conventions only.

## Direction from the owner (2026-12-03)

Stay close to the Garmin Connect look, and borrow selectively. The references below were named by the owner. The notes on each come from general knowledge, not from looking at the apps, so treat them as a starting point and check the result by eye.

- **Garmin Connect (base):** the metric charts and the way a day is laid out. Keep that familiarity.
- **Stamina:** the activity icons. Borrow the idea of one distinct, consistent icon per activity type (the current solid badges are the place to improve). Do not copy the green checkboxes or the glow around colours.
- **Hevy:** liked for its overall design. Use as a general reference for clean list rows and typography, not for a Strength tab (see below).
- **Strava:** the activity log rows and the workout detail. Reference for the log-to-sheet transition.
- **Suunto:** clean, calm data screens. Reference for spacing and restraint.

**Strength tab: hide it, keep the code (owner decision).** Do this first in the run. Remove Strength from the tab bar, the tab list and routing, so the app has four tabs (Today, Recovery, Training, Schedule). Leave `app/src/tabs/strength/`, its tests, its e2e script and docs in place, and note in `docs/REBUILD.md` how to bring it back. If a hash like `#strength` is opened, fall back to Today. Do not polish the Strength code. Make sure no other tab breaks when it is hidden (links to it, the gallery, snapshots, e2e). Update the tab count in tests and docs.

Looking up the apps (owner allowed it): in step 1, search the web for screenshots and design write-ups of Stamina, Hevy, Strava, Suunto and Garmin Connect, and note what to borrow for each change. The network proxy may block some hosts. If screenshots cannot be fetched or viewed, use written descriptions and say so in the report instead of guessing. Never copy assets, icons or text from these apps, and never redraw them to match. Take ideas only.

Activity icons (owner chose option 1): use an open-licence icon set, not our own drawings. Candidates: Phosphor (MIT), Tabler (MIT), Lucide (ISC), Material Symbols (Apache 2.0). Pick the closest match per activity (run, swim, bike, walk, hike, climb, strength, yoga, row and the rest in use), preferably all from one set so the stroke and style are consistent. Use solid or fill variants to keep the "solid glyphs in currentColor" rule. Copy only the SVG paths into `lib/icons.js` (no runtime dependency, strict CSP safe). Check each at 24 px and 16 px on the activity-colour tiles. Record the source set, version and licence text in `docs/REBUILD.md` and keep the licence file in the repo (for example `app/src/lib/ICONS-LICENSE.md`). Check the licence by reading it from the set's own repository, not from memory.

Cut explanations (owner decision): the owner is the only user. Remove text that explains how a value is calculated or what a field means: "how this is worked out" folds, method notes, glossary lines, help text under tiles and charts, and long info sheets. Do this in step 1 as part of the audit, tab by tab, and list what was removed in the report.
Keep:
- Units and short labels.
- Status words (go, steady, easy).
- A one-word "estimate" tag on values the app calculates itself, such as VO2 max and training status, because they differ from Garmin's own numbers.
- Warnings that the data is missing, stale or too thin to trust, and the "not updating" state.
- Chart accessible names and "Show numbers" tables.
Also remove the matching text from the Python `summary` where it exists only as an explanation, and update the frozen test values on purpose. Leave the method docs in `docs/` as they are; only the app text goes.

Hard bans: no glow or blur around colours, no green checkbox or tick marks as decoration, no gradient fills behind data (a flat or very subtle area fill under a line is fine).

Out of scope for tonight: customization (reorder or hide cards, choose charts). It is a feature, not polish. Estimate 5 to 8 % of usage. Do it as its own step after this pass.

Ponytail plugin (owner added it, github.com/DietrichGebert/ponytail, MIT): it is an always-on prompt that pushes the agent toward less code. If it is loaded, set it to `lite` (`/ponytail lite`) and keep it there for the whole run (owner decision), because this run adds code on purpose (shared chart, motion, swipe, icons). Do not run `/ponytail-review`, `/ponytail-audit` or `band import`. The plugin's hooks were not read, so do not rely on it.

Unslop plugin (owner asked for it, github.com/heydamir/unslop, CC BY 4.0, one skill, no hooks): installed in the cloud container with `claude plugin install unslop --marketplace heydamir/unslop`. If the container was reset, run that command again, then `/reload-plugins`. Use `/unslop` on each tab after the audit in step 1 and again after step 6, to find AI-looking patterns (glows, gradients, uneven spacing, shouty copy). Its fixes must follow this plan's bans and the CLAUDE.md design rules. If it disagrees, the plan wins. Do not connect an image-generation service or accept paid generation. Do not run its story-video or live-site snapshot scripts. Its scripts were not read.

## Estimate

- Time: 3 to 5 hours of wall clock with two agents at a time.
- Usage: about 25 to 35 % of one full plan period. The rebuild used about 59 %.
- Steps 1 to 3 alone: about 12 %. Steps 4 to 6: about 15 %. Step 7 to 8: about 6 %.

## Rules for the run

- Do not open a PR. Push to the dev branch; fast-forward `main` only after the full check passes.
- Look at the screenshots yourself before recording a snapshot baseline. A baseline recorded from a broken state hides bugs.
- Cut anything that does not clearly help. Spend boldness in one place.
- If usage runs low, stop after a finished step and report what remains.
