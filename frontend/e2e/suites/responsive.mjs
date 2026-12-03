// UseItUp responsive check: every app page at phone, tablet and desktop widths.
// Checks: no horizontal overflow, a visible page heading, and the right navigation
// (bottom bar below 1024px, sidebar from 1024px). Saves a screenshot of each.
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

const BASE = E2E.base;
const RUN = E2E.runId;
const SHOTS = E2E.shots;
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (l, ok, info = "") => { results.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${l}${info ? " - " + info : ""}`); };
async function visible(l, timeout = 15000) { try { await l.waitFor({ state: "visible", timeout }); return true; } catch { return false; } }
async function waitPath(page, p, timeout = 20000) { try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; } }

const WIDTHS = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1024, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
];

const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const context = await browser.newContext({ timezoneId: "Africa/Casablanca", viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));

try {
  // --- Account with realistic data ---------------------------------------------------
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill("Responsive Tester");
  await page.getByLabel("Email").fill(`e2e-${RUN}-resp@example.com`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Create account" }).click();
  const profile = await (await saved).json();
  check("register test account", await waitPath(page, "/"));
  const summaryRes = page.waitForResponse((r) => r.url().includes("/api/dashboard/summary") && r.status() === 200);
  await page.goto(`${BASE}/`);
  const today = (await (await summaryRes).json()).today;
  const seed = spawnSync(E2E.python, ["-I", E2E.seedImpactScript, profile.uid, today], { cwd: E2E.backendDir, encoding: "utf8" });
  check("seed history (eaten / wasted items)", seed.status === 0, (seed.stdout || seed.stderr).trim().split("\n").pop());
  const [y, m, d] = today.split("-").map(Number);
  const plus = (n) => new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  await page.goto(`${BASE}/inventory/new`);
  for (const [name, days, last] of [["Greek yogurt", 0, false], ["Fresh salmon with a rather long product name", 1, false], ["Old cheese", -2, true]]) {
    await page.getByLabel("Product name").fill(name);
    if (days < 0) await page.locator('input[name="purchase_date"]').fill(plus(-9));
    await page.locator('input[name="expiration_date"]').fill(plus(days));
    await page.locator('input[name="price"]').fill("3.50");
    const res = page.waitForResponse((r) => r.url().endsWith("/api/foods") && r.request().method() === "POST");
    await page.getByRole("button", { name: last ? "Save item" : "Save & add another" }).click();
    await res;
  }
  await waitPath(page, "/inventory");
  const foodId = await page.locator('[data-testid="food-card"] a').first().getAttribute("href");

  const PAGES = [
    ["dashboard", "/", null],
    ["inventory", "/inventory", "My inventory"],
    ["add-food", "/inventory/new", "Add food"],
    ["edit-food", foodId, null],
    ["notifications", "/notifications", "Notifications"],
    ["impact", "/impact", "Your impact"],
    ["profile", "/profile", "Profile & settings"],
  ];

  for (const vp of WIDTHS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const desktopNav = vp.width >= 1024;
    for (const [name, url, heading] of PAGES) {
      await page.goto(`${BASE}${url}`);
      const h1 = heading ? page.getByRole("heading", { level: 1, name: heading }) : page.getByRole("heading", { level: 1 }).first();
      const loaded = await visible(h1);
      await page.waitForTimeout(700); // let charts / images settle
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const visibleEl = (sel) => { const el = document.querySelector(sel); if (!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
        return {
          scroll: document.documentElement.scrollWidth, vw,
          sidebar: visibleEl("aside nav[aria-label='Main']"),
          bottomNav: visibleEl("body > div nav.fixed[aria-label='Main']") || [...document.querySelectorAll("nav[aria-label='Main']")].some((n) => n.className.includes("fixed") && n.getBoundingClientRect().height > 0 && getComputedStyle(n).display !== "none"),
        };
      });
      const navOk = desktopNav ? m.sidebar && !m.bottomNav : m.bottomNav && !m.sidebar;
      check(`${vp.name} ${vp.width}px · ${name}: loads, no overflow, ${desktopNav ? "sidebar" : "bottom nav"}`,
        loaded && m.scroll <= m.vw && navOk, `scrollWidth=${m.scroll}/${m.vw} sidebar=${m.sidebar} bottomNav=${m.bottomNav}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${vp.width}-${name}.png`, fullPage: true });
    }
  }
  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  check("suite ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
