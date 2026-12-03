#!/usr/bin/env node
// Browser checks of the monthly summary on the BUILT app (app/dist). The clock is faked with page.clock.setFixedTime.
//   npm run build && node scripts/e2e-monthly.mjs [--shots DIR]      (PYTHON=... for the fixture; see e2e-ss-lib.mjs)
// The fixture ends on 2 Dec 2026 with Oct and Nov complete, so "2 Dec" shows November and "10 Dec" is outside days 1 to 3.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PASSPHRASE } from "./fixture.mjs";
import { axe, badText, finish, noSideways, ok, open, setDataEnc, variantData } from "./e2e-ss-lib.mjs";

const args = process.argv.slice(2);
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-monthly-shots"));
fs.mkdirSync(SHOTS, { recursive: true });
const DEC2 = "2026-12-02T09:30:00Z", DEC10 = "2026-12-10T09:30:00Z";
const seenKey = (page) => page.evaluate(() => localStorage.getItem("monthly-seen"));
const dialog = (page) => page.locator('[role="dialog"]');
const button = (page) => page.locator("#view button", { hasText: "November summary" });
async function unlockAgain(page) { // a reload locks the app (no "Remember"), so unlock again
  await page.fill("#pass", PASSPHRASE);
  await page.uncheck("#remember");
  await page.click("#unlock-btn");
  await page.waitForSelector("#app #view > *", { timeout: 15000 });
  await page.waitForTimeout(350);
}

await setDataEnc(variantData("full"));

for (const width of [390, 1280]) {
  const tag = `Dec 2 @${width}`;
  const { ctx, page, problems } = await open("none", width, { now: DEC2, seen: false });
  ok(await dialog(page).isVisible(), `${tag}: sheet opens by itself`);
  ok((await page.locator("#sheet-title").innerText()) === "November in numbers", `${tag}: title`);
  ok((await seenKey(page)) === "2026-11", `${tag}: month marked seen when shown`);
  const text = await dialog(page).innerText();
  ok(["Workouts", "Sleep", "HRV", "Resting heart rate", "Training load"].every((w) => text.includes(w)), `${tag}: readings present`);
  ok(/from October/.test(text), `${tag}: changes against the month before`);
  ok(!/\bNaN\b|undefined|null/.test(text), `${tag}: no NaN or undefined text`);
  ok((await page.evaluate(() => document.getAnimations().length)) === 0, `${tag}: no animation with reduced motion`);
  ok(await noSideways(page), `${tag}: no sideways scroll`);
  await page.screenshot({ path: path.join(SHOTS, `sheet-${width}.png`) });
  await axe(page, `${tag} sheet`);
  await page.keyboard.press("Tab");
  ok(await page.evaluate(() => !!document.activeElement.closest('[role="dialog"]')), `${tag}: focus stays inside the sheet`);
  await page.keyboard.press("Escape");
  ok(!(await dialog(page).count()), `${tag}: Escape closes it`);
  ok(await button(page).isVisible(), `${tag}: Today button shows`);
  const box = await button(page).boundingBox();
  ok(box.height >= 43.5 && box.width >= 43.5, `${tag}: button is 44 px`);
  await page.screenshot({ path: path.join(SHOTS, `today-button-${width}.png`) });
  await axe(page, `${tag} today`);
  await button(page).click();
  ok(await dialog(page).isVisible(), `${tag}: button reopens the sheet`);
  await page.keyboard.press("Escape");
  ok(await page.evaluate(() => document.activeElement?.textContent?.includes("November summary")), `${tag}: focus returns to the button`);
  await page.reload();
  await unlockAgain(page);
  ok(!(await dialog(page).count()), `${tag}: not again after a reload`);
  ok(await button(page).isVisible(), `${tag}: button still there after a reload`);
  ok(problems.length === 0, `${tag}: no console errors${problems.length ? ` -> ${problems.join("; ")}` : ""}`);
  await ctx.close();
}

{ // days 4 and later: neither
  const { ctx, page, problems } = await open("none", 390, { now: DEC10, seen: false });
  ok(!(await dialog(page).count()), "Dec 10: no sheet");
  ok(!(await button(page).count()), "Dec 10: no button");
  ok((await seenKey(page)) === null, "Dec 10: nothing marked seen");
  ok(problems.length === 0, "Dec 10: no console errors");
  await ctx.close();
}

{ // already seen on this device: no sheet, the button stays
  const { ctx, page } = await open("none", 390, { now: DEC2 });
  ok(!(await dialog(page).count()), "seen: no sheet");
  ok(await button(page).isVisible(), "seen: button shows");
  await ctx.close();
}

{ // storage that throws must not break anything
  const { ctx, page, problems } = await open("none", 390, { now: DEC2, seen: false, blockSeen: true });
  ok((await page.locator("#view").innerText()).length > 0 && !(await badText(page)), "blocked storage: app still works");
  ok(problems.length === 0, `blocked storage: no console errors${problems.length ? ` -> ${problems.join("; ")}` : ""}`);
  await ctx.close();
}

for (const width of [320, 390]) { // 200 % text
  const { ctx, page } = await open("none", width, { now: DEC2, seen: false });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.waitForTimeout(200);
  ok(await noSideways(page), `sheet @${width}: no sideways scroll at 200% text`);
  ok((await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)), `sheet @${width}: card does not overflow at 200% text`);
  if (width === 320) await page.screenshot({ path: path.join(SHOTS, "sheet-320-200pct.png") });
  await ctx.close();
}

await finish("monthly", SHOTS);
