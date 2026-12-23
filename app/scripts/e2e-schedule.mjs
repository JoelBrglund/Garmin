#!/usr/bin/env node
// Browser checks of the Schedule tab on the BUILT app (app/dist), in Chrome via Playwright.
//   npm run build && node scripts/e2e-schedule.mjs [--shots DIR]      (PYTHON=... for the fixture; see e2e-ss-lib.mjs)
// Variants: full, no-hevy, short-history, no-activities, bare, no-summary. Widths 390, 320, 1280. Checks: no sideways scroll
// (also at 200 % text), controls >= 44 px, one-line session rows, axe (everything open), no console errors, then behaviour:
// climbing length picker (focus kept, saved), goal, skip and restore, move, add, remove, mark done, a saved plan from the old
// app, and the whole page by keyboard.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { axe, badText, failed, finish, noSideways, ok, open, setDataEnc, smallTargets, tinyText, variantData } from "./e2e-ss-lib.mjs";

const args = process.argv.slice(2);
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-schedule-shots"));
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = "garmin-schedule-v1";
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), KEY);
const TODAY = "2026-12-02";

for (const variant of ["full", "no-hevy", "short-history", "no-activities", "bare", "no-summary"]) {
  await setDataEnc(variantData(variant));
  for (const width of [390, 320, 1280]) {
    const tag = `${variant} ${width}px`;
    const { ctx, page, problems } = await open("schedule", width);
    ok(await noSideways(page), `${tag}: no sideways scroll`);
    ok((await page.innerText("header")).includes("Next 7 days"), `${tag}: plan summary shown`);
    ok((await page.locator('#view [role="group"][aria-label="Week overview"] button').count()) === 7, `${tag}: seven strip columns`);
    ok((await page.locator('#view [id^="sched-day-"]').count()) === 7, `${tag}: seven day sections`);
    const small = await smallTargets(page);
    ok(small.length === 0, `${tag}: controls >= 44 px${small.length ? ` (${small.slice(0, 5).join(", ")})` : ""}`);
    const tiny = await tinyText(page);
    ok(tiny.length === 0, `${tag}: no text under 12 px${tiny.length ? ` (${tiny.join(", ")})` : ""}`);
    ok(!(await badText(page)), `${tag}: no NaN or undefined text`);
    if (width <= 390) {
      const tall = await page.evaluate(() => [...document.querySelectorAll('#view button[aria-label^="More options for"]')].map((b) => ({ n: b.getAttribute("aria-label"), h: b.parentElement.getBoundingClientRect().height })).filter((x) => x.h > 64));
      ok(tall.length === 0, `${tag}: every session row is one line${tall.length ? ` (${tall.map((x) => `${x.n} ${Math.round(x.h)}`).join(", ")})` : ""}`);
    }
    await axe(page, tag);
    await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
    await page.waitForTimeout(150);
    await axe(page, `${tag} (folds open)`);
    ok(await noSideways(page), `${tag}: no sideways scroll with folds open`);
    if (variant === "full" || width === 390) await page.screenshot({ path: path.join(SHOTS, `schedule-${variant}-${width}.png`), fullPage: true });
    if (variant === "full" && width !== 1280) {
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await page.waitForTimeout(300);
      ok(await noSideways(page), `${tag}: no sideways scroll at 200% text`);
      await page.screenshot({ path: path.join(SHOTS, `schedule-${variant}-${width}-200pct.png`), fullPage: true });
    }
    ok(problems.length === 0, `${tag}: no console errors or failed requests${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
    await ctx.close();
  }
}

/* ---- behaviour on the full fixture ---- */
const full = variantData("full");
await setDataEnc(full);
{
  const { ctx, page } = await open("schedule", 390);
  const row = page.locator(`#sched-day-${TODAY}`);
  ok((await row.innerText()).includes("Done") && (await row.getByRole("button", { name: "Mark done" }).count()) === 0, "climb the watch recorded: done, nothing to tick");
  await ctx.close();
}
await setDataEnc({ ...full, activities: full.activities.filter((a) => a.type !== "bouldering") }); // the rest: climbs ticked by hand
{
  const { ctx, page, problems } = await open("schedule", 390);
  const planned = () => page.textContent("#updated");
  // climbing length picker: first climb is today's
  const sel = page.locator(`select[data-len-id="${TODAY}:climb"]`);
  ok((await sel.getAttribute("aria-label")) === "Climbing length, 105 minutes", "climb: picker label says the length");
  ok((await sel.locator("option").count()) === 11, "climb: 11 lengths (90 to 240)");
  const before = await planned();
  await sel.selectOption("150");
  await page.waitForTimeout(200);
  ok((await page.locator(`select[data-len-id="${TODAY}:climb"]`).getAttribute("aria-label")) === "Climbing length, 150 minutes", "climb: label follows the choice");
  ok(await page.evaluate((id) => document.activeElement?.dataset?.lenId === id, `${TODAY}:climb`), "climb: focus stays on the picker");
  ok((await saved(page)).custom[`${TODAY}:climb`] === 150, "climb: length saved under custom");
  ok((await planned()) !== before, `climb: training time changed (${before} -> ${await planned()})`);
  // mark done
  await page.getByRole("button", { name: "Mark done" }).first().click();
  await page.waitForTimeout(150);
  ok((await saved(page)).done[`${TODAY}:climb`] === true, "climb: mark done saved");
  ok((await page.locator(`#sched-day-${TODAY}`).innerText()).includes("Done"), "climb: shows Done");
  // goal
  await page.getByRole("button", { name: /^Maintain/ }).click();
  await page.waitForTimeout(150);
  ok((await saved(page)).goal === "maintain", "goal: Maintain saved");
  ok((await page.getByRole("button", { name: /^Maintain/ }).getAttribute("aria-pressed")) === "true", "goal: Maintain pressed");
  const sw = page.getByRole("button", { name: /^Switch to / });
  if (await sw.count()) { await sw.first().click(); ok((await saved(page)).goal !== "maintain", "goal: Switch to the suggestion works"); }
  await page.getByRole("button", { name: /^Improve/ }).click();
  // skip and restore an extra
  const more = page.getByRole("button", { name: "More options for Easy bike" }).first();
  await more.click();
  ok((await more.getAttribute("aria-expanded")) === "true", "menu: expanded state");
  await page.locator(`#sched-day-${TODAY}`).getByRole("button", { name: "Skip" }).click();
  await page.waitForTimeout(150);
  ok(Object.keys((await saved(page)).skip).length === 1, "skip: saved");
  ok((await page.locator(`#sched-day-${TODAY}`).innerText()).includes("Skipped"), "skip: shows Skipped");
  await page.getByRole("button", { name: "More options for Easy bike" }).first().click();
  await page.locator(`#sched-day-${TODAY}`).getByRole("button", { name: "Restore" }).click();
  await page.waitForTimeout(150);
  ok(Object.keys((await saved(page)).skip).length === 0, "restore: skip cleared");
  // add a session on Saturday
  await page.getByRole("button", { name: /^Add a session on Sat/ }).click();
  ok((await page.locator('[role="dialog"]').count()) === 1, "add: sheet opens");
  await page.locator('[role="dialog"] button', { hasText: "Bike" }).click();
  await page.locator('[role="dialog"] button', { hasText: /^30m$/ }).click();
  await page.waitForTimeout(200);
  let st = await saved(page);
  ok(JSON.stringify(st.moves["2026-12-05"]) === '["bike"]' && st.custom["2026-12-05:bike"] === 30, "add: bike 30 min on Saturday saved");
  ok((await page.locator('[role="dialog"]').count()) === 0, "add: sheet closed");
  // move it to Sunday-after? move Saturday bike to Thursday, then remove
  await page.getByRole("button", { name: "More options for Bike" }).first().click();
  await page.locator("#view").getByRole("button", { name: "Move" }).first().click();
  await page.locator('[role="dialog"] button', { hasText: /^Thu/ }).first().click();
  await page.waitForTimeout(200);
  st = await saved(page);
  ok(JSON.stringify(st.moves["2026-12-03"]).includes("bike") && st.custom["2026-12-03:bike"] === 30, "move: bike moved to Thursday with its length");
  await page.getByRole("button", { name: "More options for Bike" }).first().click();
  await page.locator("#view").getByRole("button", { name: "Remove" }).first().click();
  await page.waitForTimeout(200);
  st = await saved(page);
  ok(!JSON.stringify(st.moves["2026-12-03"]).includes("bike"), "remove: bike gone");
  // reset
  await page.locator("#sched-how summary").click();
  await page.getByRole("button", { name: "Reset to the standard week" }).click();
  await page.waitForTimeout(150);
  st = await saved(page);
  ok(Object.keys(st.moves).length === 0 && Object.keys(st.custom).length === 0, "reset: moves and lengths cleared");
  // strip jump
  await page.locator('[role="group"][aria-label="Week overview"] button').nth(4).click();
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.activeElement?.id === "sched-day-2026-12-06"), "strip: a column focuses its day");
  // last 7 days and calendar card exist
  ok((await page.locator("#sched-past summary").textContent()).includes("done"), "last 7 days: summary counts");
  ok((await page.locator("#cal-card").count()) === 1, "calendar card shown");
  ok(problems.length === 0, `behaviour: no console errors${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
  await ctx.close();
}
/* a plan saved by the old app keeps working (same key, same shape) */
{
  const old = { goal: "maintain", moves: { "2026-12-03": ["swim", "bike"] }, done: {}, skip: {}, custom: { [`${TODAY}:climb`]: 165, "2026-12-03:bike": 60 }, improveSince: null, capSince: null };
  const { ctx, page, problems } = await open("schedule", 390, { saved: { [KEY]: JSON.stringify(old) } });
  ok((await page.getByRole("button", { name: /^Maintain/ }).getAttribute("aria-pressed")) === "true", "saved plan: goal restored");
  ok((await page.locator(`select[data-len-id="${TODAY}:climb"]`).getAttribute("aria-label")) === "Climbing length, 165 minutes", "saved plan: climbing length restored");
  ok((await page.locator("#sched-day-2026-12-03").innerText()).includes("1h 00m"), "saved plan: added bike length restored");
  ok(problems.length === 0, "saved plan: no console errors");
  await ctx.close();
}
/* the whole page by keyboard */
{
  const { ctx, page, problems } = await open("schedule", 390);
  const tabTo = async (pred, max = 80) => { for (let i = 0; i < max; i++) { await page.keyboard.press("Tab"); if (await page.evaluate(pred)) return true; } return false; };
  await page.evaluate(() => document.querySelector("#view").scrollIntoView());
  await page.focus('[role="group"][aria-label="Week overview"] button');
  await page.keyboard.press("Enter");
  ok(await page.evaluate(() => document.activeElement?.id === "sched-day-2026-12-02"), "keyboard: Enter on a strip column focuses its day");
  ok(await tabTo(() => document.activeElement?.getAttribute("aria-label") === "Climbing length, 105 minutes"), "keyboard: Tab reaches the climbing picker");
  ok(await tabTo(() => document.activeElement?.getAttribute("aria-label") === "More options for Rock climbing"), "keyboard: Tab reaches the More button");
  await page.keyboard.press("Space");
  ok((await page.getAttribute('button[aria-label="More options for Rock climbing"]', "aria-expanded")) === "true", "keyboard: Space opens the menu");
  ok(await tabTo(() => document.activeElement?.textContent === "Move"), "keyboard: Tab reaches Move");
  await page.keyboard.press("Enter");
  ok((await page.locator('[role="dialog"]').count()) === 1, "keyboard: Enter opens the Move sheet");
  await page.keyboard.press("Escape");
  ok((await page.locator('[role="dialog"]').count()) === 0, "keyboard: Escape closes the sheet");
  ok(problems.length === 0, "keyboard: no console errors");
  await ctx.close();
}
{
  const { ctx, page } = await open("schedule", 390, { forcedColors: "active" });
  ok(await noSideways(page), "forced colors: no sideways scroll");
  await page.screenshot({ path: path.join(SHOTS, "schedule-full-390-forced.png"), fullPage: true });
  await ctx.close();
}
await finish(failed() ? "Schedule" : "Schedule", SHOTS);
