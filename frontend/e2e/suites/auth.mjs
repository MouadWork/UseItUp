// UseItUp M2 end-to-end auth test against the REAL Firebase project.
// Usage: node auth.e2e.mjs <runId>   (frontend on http://localhost:5173, backend on :8000)
// Never prints passwords or tokens. Test accounts use e2e-<runId>-*@example.com.
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";

const BASE = E2E.base;
const CHROME = E2E.chrome;
const RUN = E2E.runId;
if (!RUN) throw new Error("runId required");
const TZ = "Africa/Casablanca";
const EMAIL = `e2e-${RUN}-alice@example.com`;
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const NAME = "Alice Tester";

const results = [];
function check(label, ok, info = "") {
  results.push({ label, ok: !!ok });
  console.log(`[${ok ? "PASS" : "FAIL"}] ${label}${info ? " - " + info : ""}`);
}
const path = (page) => new URL(page.url()).pathname;
async function visible(locator, timeout = 15000) {
  try { await locator.waitFor({ state: "visible", timeout }); return true; } catch { return false; }
}
async function waitPath(page, p, timeout = 15000) {
  try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ timezoneId: TZ, viewport: { width: 1280, height: 860 } });
const page = await context.newPage();
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(String(e.message).slice(0, 160)));

try {
  // 1. Protected pages redirect to /login when signed out
  for (const p of ["/", "/inventory", "/impact", "/profile", "/notifications"]) {
    await page.goto(BASE + p);
    check(`signed out: ${p} redirects to /login`, await waitPath(page, "/login"));
  }

  // 2. Registration validation (client side)
  await page.goto(BASE + "/register");
  await page.getByRole("button", { name: "Create account" }).click();
  check("register: empty form shows field errors",
    await visible(page.getByText("Please enter your name.")) &&
    await visible(page.getByText("Please enter a valid email address.")) &&
    await visible(page.getByText("Use at least 8 characters.")));
  check("register: shows detected browser time zone", await visible(page.getByText(TZ)));

  // 3. Real registration
  await page.getByLabel("Your name").fill(NAME);
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  const patch = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH", { timeout: 20000 });
  await page.getByRole("button", { name: "Create account" }).click();
  const patchRes = await patch;
  const profile = await patchRes.json();
  check("register: profile saved through FastAPI (PATCH /api/users/me)", patchRes.status() === 200, `HTTP ${patchRes.status()}`);
  check("register: name saved", profile.display_name === NAME);
  check("register: browser IANA time zone saved", profile.timezone === TZ, `timezone=${profile.timezone}`);
  check("register: default currency USD", profile.currency?.code === "USD");
  check("register: lands on dashboard", await waitPath(page, "/"));
  check("register: sidebar shows the user", await visible(page.getByText(NAME).first()));
  console.log(`UID=${profile.uid}`);

  // 4. Session persists across reload
  await page.reload();
  check("reload keeps the session", (await waitPath(page, "/")) && await visible(page.getByText(NAME).first()));

  // 5. Profile page shows real API data
  await page.goto(BASE + "/profile");
  const main = page.getByRole("main");
  check("profile page shows name, email and time zone",
    await visible(main.getByText(EMAIL).first()) && (await page.locator('[name="timezone"]').inputValue()) === TZ && (await page.locator('[name="display_name"]').inputValue()) === NAME);

  // 6. Logout clears the session and redirects to /login
  await main.getByRole("button", { name: "Sign out" }).click();
  check("logout redirects to /login", await waitPath(page, "/login"));
  const authEntries = await page.evaluate(() => new Promise((resolve) => {
    const req = indexedDB.open("firebaseLocalStorageDb");
    req.onerror = () => resolve(-1);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("firebaseLocalStorage")) return resolve(0);
      const countReq = db.transaction("firebaseLocalStorage").objectStore("firebaseLocalStorage").count();
      countReq.onsuccess = () => resolve(countReq.result);
      countReq.onerror = () => resolve(-1);
    };
  }));
  check("logout clears the stored Firebase session", authEntries === 0, `stored auth entries=${authEntries}`);
  await page.goto(BASE + "/profile");
  check("after logout, protected page redirects to /login", await waitPath(page, "/login"));
  await page.reload();
  check("after logout + reload, still signed out", await waitPath(page, "/login"));

  // 7. Friendly Firebase errors
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD + "-wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  check("wrong password shows a friendly message",
    await visible(page.getByText("That email and password don't match. Please try again.")));

  await page.goto(BASE + "/register");
  await page.getByLabel("Your name").fill("Duplicate");
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  check("duplicate email shows a friendly message",
    await visible(page.getByText("An account with this email already exists. Try signing in instead.")));

  // 8. Deep link: login returns the user to the page they wanted
  await page.goto(BASE + "/impact");
  await waitPath(page, "/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  check("login returns to the originally requested page (/impact)", await waitPath(page, "/impact"));

  // 9. Token refresh: one 401 -> forced refresh -> retry succeeds, user stays signed in
  let meCalls = 0;
  let tokenRefreshes = 0;
  const onRequest = (req) => { if (req.url().includes("securetoken.googleapis.com")) tokenRefreshes++; };
  page.on("request", onRequest);
  await page.route("**/api/users/me", async (route) => {
    meCalls++;
    if (meCalls === 1) {
      await route.fulfill({ status: 401, contentType: "application/json",
        body: JSON.stringify({ error: { code: "unauthorized", message: "Your session is invalid or has expired." } }) });
    } else {
      await route.continue();
    }
  });
  await page.reload();
  const stayed = await waitPath(page, "/impact") && await visible(page.getByText(NAME).first());
  check("401 once: token force-refreshed and request retried", meCalls === 2 && tokenRefreshes >= 1,
    `api calls=${meCalls}, token refreshes=${tokenRefreshes}`);
  check("401 once: user stays signed in", stayed && path(page) === "/impact");
  await page.unroute("**/api/users/me");
  page.off("request", onRequest);

  // 10. Temporary failures never sign out: 503, 500 (non-JSON), network failure
  const failures = [
    ["503 service unavailable", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "service_unavailable", message: "Temporarily unavailable." } }) })],
    ["500 non-JSON", (r) => r.fulfill({ status: 500, contentType: "text/plain", body: "boom" })],
    ["network failure", (r) => r.abort("failed")],
  ];
  for (const [label, handler] of failures) {
    await page.route("**/api/users/me", handler);
    await page.reload();
    const errorShown = await visible(page.getByText("We couldn't load your account"));
    check(`${label}: shows retryable error, NOT signed out`, errorShown && path(page) === "/impact", `path=${path(page)}`);
    await page.unroute("**/api/users/me");
    await page.getByRole("button", { name: "Try again" }).click();
    check(`${label}: "Try again" recovers`, await visible(page.getByText(NAME).first()));
  }

  // 11. Genuinely invalid session: API keeps answering 401 even to a fresh token -> sign out
  await page.route("**/api/users/me", (r) => r.fulfill({ status: 401, contentType: "application/json",
    body: JSON.stringify({ error: { code: "unauthorized", message: "Your session is invalid or has expired." } }) }));
  await page.reload();
  check("persistent 401: signed out and sent to /login", await waitPath(page, "/login"));
  check("persistent 401: login page explains the session ended",
    await visible(page.getByText("Your session has ended")));
  await page.unroute("**/api/users/me");

  // 12. Real backend still rejects a tampered token (no mocks)
  const tampered = await page.evaluate(async () => {
    const r = await fetch("/api/users/me", { headers: { Authorization: "Bearer eyJhbGciOiJSUzI1NiJ9.e30.invalid" } });
    return r.status;
  });
  check("real backend rejects a forged token", tampered === 401, `HTTP ${tampered}`);

  check("no uncaught page errors", consoleErrors.length === 0, consoleErrors.join(" | "));
} catch (error) {
  check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 300));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
