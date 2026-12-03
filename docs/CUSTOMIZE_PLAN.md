# Customization plan

Run this only after the premium polish run (`docs/PREMIUM_PLAN.md`) has finished and its changes are on `main`. If that run is not finished, stop and report.

Goal: the owner can change what the app shows without touching code. This is a feature, so it needs tests.

## Scope

1. **Reorder and hide cards** on Today, Recovery and Training. An "Edit layout" button on each tab opens edit mode: move up, move down, hide. Buttons are 44 px, with no drag-only controls (drag is hard on a phone and for keyboard users).
2. **Choose the headline numbers** on Today: pick which of HRV, resting HR, sleep, load ratio and fitness markers show in the top tiles.
3. **Default chart range** per tab (7, 30, 90 days).
4. **Reset to default** for each tab and for everything.
5. Hidden cards stay reachable: a "Hidden (n)" row at the bottom lists them with a Show button, so nothing is lost by accident.

Out of scope: syncing settings between phone and computer (settings are stored per device), the Strength tab (hidden by the polish run), any new data.

## How

- Pure logic in `app/src/lib/layout.js`: default layout per tab, apply saved layout to the list of cards, drop unknown ids, add new cards that did not exist when it was saved. No `window` or `localStorage` at import time.
- Storage in `app/src/services/layout-store.js`. Key `layout-v1`. Wrap every read and write in try/catch. Falls back to defaults if storage is missing or broken. Settings never go into `data.enc` or the repo.
- Signals in `app/src/state/store.js`. Tabs render cards from the ordered list.
- Keep the rules in CLAUDE.md: CSS Modules, tokens only, no inline style attributes, strict CSP, controls at least 44 px, focus ring, reduced motion. Move and hide actions announce the result to screen readers (for example "Sleep moved up, position 2 of 6"), and focus stays on the moved item.
- Wording: plain verbs. "Edit layout", "Done", "Reset to default", "Show".

## Tests

- Unit tests for `layout.js`: default, saved order, unknown ids, new cards, hide, reset, corrupt saved value.
- e2e: edit mode on each tab by touch size and by keyboard, order survives reload, reset works, hidden card can be shown again, axe-core clean, no console errors.
- Update snapshots only after looking at the screenshots.
- Update `docs/tabs/*.md` and `docs/REBUILD.md`.

## Estimate

About 1.5 to 2 hours and 5 to 8 % of a plan period. One agent on a cheaper model for the logic and tests, one for the UI.

## Rules

- No PR. Push to `claude/festive-shannon-1ps1oh`. Fast-forward `main` only after `npm run check`, the Python tests and every e2e script pass.
- Check usage before starting. If less than about 10 % is left, stop and report instead of starting.
