import { chromium } from "playwright";
import fs from "node:fs";

const OUT = "E:/Cert/CRTO/BloodyAD/.impeccable/review";
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();

async function settle() {
  await page.waitForTimeout(500);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
}

await page.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await settle();
await page.screenshot({ path: `${OUT}/overview-desktop.png`, fullPage: false });
await page.screenshot({ path: `${OUT}/overview-desktop-full.png`, fullPage: true });

// command detail: get membership
await page.getByRole("button", { name: /membership/i }).first().click();
await settle();
await page.screenshot({ path: `${OUT}/detail-membership.png`, fullPage: false });

// fill target + run
await page.getByPlaceholder(/sAMAccountName, DN or SID/).first().fill("casey.helpdesk");
await page.getByRole("button", { name: /^Run$/ }).click();
await page.waitForTimeout(1800);
await settle();
await page.screenshot({ path: `${OUT}/detail-membership-result.png`, fullPage: false });

// destructive command
await page.getByRole("button", { name: /^shadowCredentials$/ }).first().click();
await settle();
await page.screenshot({ path: `${OUT}/detail-shadow.png`, fullPage: false });

await page.getByPlaceholder(/sAMAccountName, DN or SID/).first().fill("build01$");
await page.getByRole("button", { name: /Review & run/ }).click();
await page.waitForTimeout(600);
await settle();
await page.screenshot({ path: `${OUT}/proof-sheet.png`, fullPage: false });

// session drawer
await page.keyboard.press("Escape");
await page.reload({ waitUntil: "networkidle" });
await settle();
await page.getByRole("button", { name: /Connect/ }).first().click();
await settle();
await page.screenshot({ path: `${OUT}/session-drawer.png`, fullPage: false });

// mobile
const m = await ctx.newPage();
await m.setViewportSize({ width: 390, height: 844 });
await m.goto("http://localhost:5173/", { waitUntil: "networkidle" });
await settle();
await m.screenshot({ path: `${OUT}/overview-mobile.png`, fullPage: true });

await browser.close();
console.log("captured");
