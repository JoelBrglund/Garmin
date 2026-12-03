#!/usr/bin/env node
// DORMANT: the Strength tab is hidden (state/store.js TABS). This script fails until the tab is added back there.
// Browser checks of the Strength tab on the BUILT app (app/dist), in Chrome via Playwright.
//   npm run build && node scripts/e2e-strength.mjs [--shots DIR]      (PYTHON=... for the fixture; see e2e-ss-lib.mjs)
// Variants: full, short-history, no-activities (Hevy kept), no-summary (Hevy but no summary), no-hevy and bare (tab hidden).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { axe, badText, failed, finish, noSideways, ok, open, setDataEnc, smallTargets, tinyText, variantData } from "./e2e-ss-lib.mjs";

const args = process.argv.slice(2);
const SHOTS = path.resolve(args.includes("--shots") ? args[args.indexOf("--shots") + 1] : path.join(os.tmpdir(), "garmin-strength-shots"));
fs.mkdirSync(SHOTS, { recursive: true });

for (const variant of ["no-hevy", "bare"]) {
  await setDataEnc(variantData(variant));
  const { ctx, page, problems } = await open("today", 390);
  ok((await page.locator('nav button[data-tab="strength"]').first().isVisible()) === false, `${variant}: Strength tab is hidden without Hevy`);
  ok(problems.length === 0, `${variant}: no console errors`);
  await ctx.close();
}

for (const variant of ["full", "short-history", "no-activities", "no-summary"]) {
  await setDataEnc(variantData(variant));
  for (const width of [390, 320, 1280]) {
    const tag = `${variant} ${width}px`;
    const { ctx, page, problems } = await open("strength", width);
    ok(await noSideways(page), `${tag}: no sideways scroll`);
    const small = await smallTargets(page);
    ok(small.length === 0, `${tag}: controls >= 44 px${small.length ? ` (${small.slice(0, 5).join(", ")})` : ""}`);
    const tiny = await tinyText(page);
    ok(tiny.length === 0, `${tag}: no text under 12 px${tiny.length ? ` (${tiny.join(", ")})` : ""}`);
    ok(!(await badText(page)), `${tag}: no NaN or undefined text`);
    if (variant === "no-summary") {
      ok((await page.locator("#view").innerText()).includes("Strength numbers are not ready"), `${tag}: calm message`);
    } else {
      ok((await page.locator("#view h2", { hasText: "Muscle balance" }).count()) === 1, `${tag}: muscle balance shown`);
      ok((await page.locator("#view h2", { hasText: "Muscle freshness" }).count()) === 1, `${tag}: freshness shown`);
    }
    if (variant === "full") {
      ok((await page.locator("#view canvas").count()) === 1, `${tag}: one lift chart drawn`);
      ok((await page.locator('#view [role="img"][aria-label*="estimated one-rep max"]').count()) === 1, `${tag}: chart has a name`);
    }
    await axe(page, tag);
    await page.evaluate(() => document.querySelectorAll("#view details").forEach((d) => { d.open = true; }));
    await page.waitForTimeout(150);
    await axe(page, `${tag} (folds open)`);
    ok(await noSideways(page), `${tag}: no sideways scroll with folds open`);
    if (variant === "full" || width === 390) await page.screenshot({ path: path.join(SHOTS, `strength-${variant}-${width}.png`), fullPage: true });
    if (variant === "full" && width !== 1280) {
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      await page.waitForTimeout(300);
      ok(await noSideways(page), `${tag}: no sideways scroll at 200% text`);
      await page.screenshot({ path: path.join(SHOTS, `strength-${variant}-${width}-200pct.png`), fullPage: true });
    }
    ok(problems.length === 0, `${tag}: no console errors or failed requests${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
    await ctx.close();
  }
}

await setDataEnc(variantData("full"));
{
  const { ctx, page, problems } = await open("strength", 390);
  const chart = () => page.locator('#view [role="img"][aria-label*="estimated one-rep max"]').getAttribute("aria-label");
  const first = await chart();
  const chips = page.locator('[role="group"][aria-label="Lift"] button');
  ok((await chips.count()) >= 3, "lift chips shown");
  ok((await chips.first().getAttribute("aria-pressed")) === "true", "first chip pressed");
  await chips.nth(1).click();
  await page.waitForTimeout(300);
  ok((await chips.nth(1).getAttribute("aria-pressed")) === "true" && (await chart()) !== first, "choosing a chip changes the chart");
  await page.locator("#view summary", { hasText: "Show numbers" }).click();
  ok((await page.locator("#view details[open] table tbody tr").count()) >= 2, "Show numbers: table has rows");
  // keyboard: Tab from a chip reaches the next chip, Enter selects it
  await chips.nth(1).focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  ok((await chips.nth(2).getAttribute("aria-pressed")) === "true", "keyboard: Tab and Enter choose the next lift");
  await page.locator("#str-signals summary").click();
  ok((await page.locator("#str-signals").getAttribute("open")) !== null, "signals fold opens");
  ok(problems.length === 0, `behaviour: no console errors${problems.length ? ` -> ${problems.slice(0, 3).join(" | ")}` : ""}`);
  await ctx.close();
}
{
  const { ctx, page } = await open("strength", 390, { forcedColors: "active" });
  ok(await noSideways(page), "forced colors: no sideways scroll");
  await page.screenshot({ path: path.join(SHOTS, "strength-full-390-forced.png"), fullPage: true });
  await ctx.close();
}
await finish(failed() ? "Strength" : "Strength", SHOTS);
