// M6: if sign-up's profile save is interrupted, the name is repaired from the Firebase account.
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";
const BASE = E2E.base;
const RUN = E2E.runId;
const results = [];
const check = (l, ok, info = "") => { results.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${l}${info ? " - " + info : ""}`); };
const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const page = await (await browser.newContext({ timezoneId: "Africa/Casablanca", viewport: { width: 1360, height: 900 } })).newPage();
try {
  // Make every profile PATCH fail during sign-up (simulates an interrupted save).
  await page.route("**/api/users/me", (r) => (r.request().method() === "PATCH" ? r.abort("failed") : r.continue()));
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill("Repair Tester");
  await page.getByLabel("Email").fill(`e2e-${RUN}-repair@example.com`);
  await page.locator('input[name="password"]').fill(`Pw-${randomBytes(12).toString("base64url")}`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 20000 });
  const firstLoad = await page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "GET" && r.status() === 200, { timeout: 20000 });
  const before = await firstLoad.json();
  check("backend profile created without a name (save was interrupted)", !before.display_name, `display_name=${before.display_name}`);
  await page.unroute("**/api/users/me");

  // Next load: the app repairs the name from the Firebase account.
  const repair = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH", { timeout: 20000 });
  await page.reload();
  const res = await repair;
  const body = res.request().postDataJSON();
  const fixed = await res.json();
  check("repair PATCH sends only the name", JSON.stringify(body) === JSON.stringify({ display_name: "Repair Tester" }), JSON.stringify(body));
  check("backend profile now has the name", res.status() === 200 && fixed.display_name === "Repair Tester");
  check("sidebar shows the repaired name", await page.locator("aside").first().getByText("Repair Tester").waitFor({ timeout: 10000 }).then(() => true, () => false));
  // No repeat repair once the name exists
  let extra = 0;
  page.on("request", (r) => { if (r.url().endsWith("/api/users/me") && r.method() === "PATCH") extra++; });
  await page.reload();
  await page.locator("aside").first().getByText("Repair Tester").waitFor({ timeout: 10000 });
  await page.waitForTimeout(1500);
  check("no further repair once the name is saved", extra === 0, `extra PATCHes=${extra}`);
} catch (e) {
  check("ran without exceptions", false, String(e?.message ?? e).slice(0, 300));
} finally { await browser.close(); }
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
