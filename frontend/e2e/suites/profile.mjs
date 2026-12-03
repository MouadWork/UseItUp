// UseItUp M6 Profile & Settings E2E against the REAL backend + Firebase.
// Usage: node profile.e2e.mjs <runId> <screenshotDir>
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";

const BASE = E2E.base;
const RUN = E2E.runId;
const SHOTS = E2E.shots;
const TZ = "Africa/Casablanca";
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (label, ok, info = "") => { results.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${label}${info ? " - " + info : ""}`); };
async function visible(l, timeout = 15000) { try { await l.waitFor({ state: "visible", timeout }); return true; } catch { return false; } }
async function waitPath(page, p, timeout = 15000) { try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; } }
const money = (v, code, decimals = 2) => new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
const emailOf = (who) => `e2e-${RUN}-${who.toLowerCase()}@example.com`;

const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const context = await browser.newContext({ timezoneId: TZ, viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const main = () => page.getByRole("main");
const field = (name) => page.locator(`[name="${name}"]`);
const tid = (id) => page.getByTestId(id);

async function register(who) {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill(`${who} Tester`);
  await page.getByLabel("Email").fill(emailOf(who));
  await page.locator('input[name="password"]').fill(PASSWORD);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Create account" }).click();
  const p = await (await saved).json();
  await waitPath(page, "/");
  return p;
}
async function login(who) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(emailOf(who));
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  return page.waitForURL((u) => new URL(u).pathname !== "/login", { timeout: 15000 }).then(() => true, () => false);
}
async function signOut() {
  await page.goto(`${BASE}/profile`);
  await main().getByRole("button", { name: "Sign out" }).click();
  return waitPath(page, "/login");
}
async function openProfile() {
  const me = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "GET" && r.status() === 200);
  await page.goto(`${BASE}/profile`);
  const body = await (await me).json();
  await visible(field("display_name"));
  return body;
}
async function save() {
  const req = page.waitForRequest((r) => r.url().endsWith("/api/users/me") && r.method() === "PATCH");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await main().getByRole("button", { name: "Save changes" }).click();
  return { body: (await req).postDataJSON(), res: await res };
}
async function dashboardSavings() {
  const res = page.waitForResponse((r) => r.url().includes("/api/dashboard/summary") && r.status() === 200);
  await page.goto(`${BASE}/`);
  const s = await (await res).json();
  await visible(tid("hero-saved"));
  return { api: s.savings, ui: (await tid("hero-saved").innerText()).trim() };
}

try {
  const created = await register("Alice");
  check("register user A (profile saved with browser time zone)", created.timezone === TZ && created.currency.code === "USD");

  // --- A priced item eaten in time, so we can prove "no conversion" later ---------
  const today = (await (async () => { const r = page.waitForResponse((x) => x.url().includes("/api/dashboard/summary") && x.status() === 200); await page.goto(`${BASE}/`); return (await r).json(); })()).today;
  await page.goto(`${BASE}/inventory/new`);
  await page.getByLabel("Product name").fill("Fresh salmon");
  const [y, m, d] = today.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  await page.locator('input[name="expiration_date"]').fill(tomorrow);
  await page.locator('input[name="price"]').fill("12.50");
  await page.getByRole("button", { name: "Save item" }).click();
  await waitPath(page, "/inventory");
  await page.locator('[data-testid="eat-first-card"]', { hasText: "Fresh salmon" }).getByRole("button", { name: "Ate it" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Mark as eaten" }).click();
  await visible(page.getByText("Marked “Fresh salmon” as eaten."));
  const before = await dashboardSavings();
  check("before: savings $12.50 in USD", before.api.saved_value === 12.5 && before.api.currency === "USD" && before.ui === "$12.50", before.ui);

  // --- Profile shows real API data ----------------------------------------------------------
  const me = await openProfile();
  check("form shows API values", (await field("display_name").inputValue()) === me.display_name && (await field("timezone").inputValue()) === me.timezone && (await field("currency").inputValue()) === me.currency.code);
  check("email shown read-only", (await field("email").inputValue()) === me.email && await field("email").isDisabled());
  check("account card shows name, time zone, currency", (await tid("account-name").innerText()) === me.display_name && (await tid("account-timezone").innerText()) === TZ.replace(/_/g, " ") && (await tid("account-currency").innerText()).includes("US Dollar"));
  check("currency list loaded from /api/currencies (29)", (await field("currency").locator("option").count()) === 29);
  check("currency explainer: label only, no conversion, no exchange rates",
    (await tid("currency-explainer").innerText()).includes("changes the label only") && (await tid("currency-explainer").innerText()).includes("does not convert amounts and does not use exchange rates") && (await tid("currency-explainer").innerText()).includes(me.currency_note));
  check("Save disabled until something changes", await main().getByRole("button", { name: "Save changes" }).isDisabled());

  // --- Validation ----------------------------------------------------------------------------------
  await field("display_name").fill("   ");
  await main().getByRole("button", { name: "Save changes" }).click();
  check("empty name rejected in the browser", await visible(page.getByText("Please enter your name.")));
  await main().getByRole("button", { name: "Reset" }).click();
  check("Reset restores saved values", (await field("display_name").inputValue()) === me.display_name);

  // --- Backend 422 shown on the field / 503 keeps the session ---------------------------------------
  await page.route("**/api/users/me", (r) => r.request().method() === "PATCH"
    ? r.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: { code: "validation_error", message: "Some fields are invalid.", details: [{ field: "timezone", message: "Unknown time zone. Use an IANA name such as 'Africa/Casablanca'." }] } }) })
    : r.continue());
  await field("timezone").selectOption("Asia/Tokyo");
  await main().getByRole("button", { name: "Save changes" }).click();
  check("backend 422 message shown under the field", await visible(page.getByText("Unknown time zone. Use an IANA name such as 'Africa/Casablanca'.")));
  await page.unroute("**/api/users/me");
  await page.route("**/api/users/me", (r) => r.request().method() === "PATCH"
    ? r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "service_unavailable", message: "Temporarily unavailable." } }) })
    : r.continue());
  await main().getByRole("button", { name: "Save changes" }).click();
  check("503 on save: error shown, still signed in, edits kept",
    await visible(page.getByText("Couldn't save your settings")) && new URL(page.url()).pathname === "/profile" && (await field("timezone").inputValue()) === "Asia/Tokyo");
  await page.unroute("**/api/users/me");

  // --- Unsaved-changes prompt -----------------------------------------------------------------------------
  await page.locator('aside nav a[href="/impact"]').click();
  check("leaving with unsaved changes asks first", await visible(page.getByRole("dialog").getByText("Leave without saving?")));
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  check("cancel stays on profile", new URL(page.url()).pathname === "/profile");
  const afterCancel = await page.evaluate(() => {
    const input = document.querySelector('[name="display_name"]');
    input.focus();
    return { openModal: [...document.querySelectorAll("dialog")].some((d) => d.matches(":modal")), focusWorks: document.activeElement === input };
  });
  check("regression: no modal left open right after Cancel; input focusable", !afterCancel.openModal && afterCancel.focusWorks, JSON.stringify(afterCancel));

  // --- Save name + time zone + currency (only changed fields sent) ------------------------------------------
  await field("display_name").fill("Alice Updated");
  await field("currency").selectOption("MAD");
  check("currency preview uses the new label", (await tid("currency-preview").innerText()) === money(12.5, "MAD"), await tid("currency-preview").innerText());
  check("warning: same number, new label", (await tid("currency-warning").innerText()).includes(`${money(12.5, "USD")}`) && (await tid("currency-warning").innerText()).includes(money(12.5, "MAD")) && (await tid("currency-warning").innerText()).includes("The number stays the same"));
  const { body, res } = await save();
  check("PATCH sends only changed fields", JSON.stringify(body) === JSON.stringify({ display_name: "Alice Updated", timezone: "Asia/Tokyo", currency: "MAD" }), JSON.stringify(body));
  check("save succeeds (200) with success message", res.status() === 200 && await visible(page.getByText("Settings saved. Amounts now show in MAD.")));
  check("sidebar name updates immediately", await visible(page.locator("aside").first().getByText("Alice Updated")));
  check("Save disabled again after saving", await main().getByRole("button", { name: "Save changes" }).isDisabled());

  // --- Persistence after refresh ------------------------------------------------------------------------------
  await page.reload();
  const after = await openProfile();
  check("settings persist after refresh (API)", after.display_name === "Alice Updated" && after.timezone === "Asia/Tokyo" && after.currency.code === "MAD");
  check("settings persist after refresh (form)", (await field("display_name").inputValue()) === "Alice Updated" && (await field("timezone").inputValue()) === "Asia/Tokyo" && (await field("currency").inputValue()) === "MAD");

  // --- No conversion: same number, new label, everywhere ----------------------------------------------------------
  const mad = await dashboardSavings();
  check("no conversion: backend still 12.5, now labelled MAD", mad.api.saved_value === 12.5 && mad.api.currency === "MAD", JSON.stringify({ v: mad.api.saved_value, c: mad.api.currency }));
  check("dashboard shows the same number with the MAD label", mad.ui === money(12.5, "MAD"), mad.ui);
  const impactRes = page.waitForResponse((r) => r.url().includes("/api/dashboard/impact") && r.status() === 200);
  await page.goto(`${BASE}/impact`);
  const impact = await (await impactRes).json();
  await visible(tid("alltime-saved"));
  check("impact page shows the same number with the MAD label", impact.currency === "MAD" && (await tid("alltime-saved").innerText()) === money(12.5, "MAD"));

  // --- "Use this device's time zone" -------------------------------------------------------------------------------
  await openProfile();
  await main().getByRole("button", { name: /Use this device's time zone/ }).click();
  check("device time zone filled in", (await field("timezone").inputValue()) === TZ);
  const tz = await save();
  check("only timezone sent and saved", JSON.stringify(tz.body) === JSON.stringify({ timezone: TZ }) && tz.res.status() === 200);

  // --- Mobile layout ------------------------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 });
  await openProfile();
  await page.waitForTimeout(800);
  const o = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
  check("mobile 390px: no horizontal overflow on profile", o.scroll <= o.vw, `scrollWidth=${o.scroll} viewport=${o.vw}`);
  await field("currency").selectOption("EUR");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/profile-mobile.png`, fullPage: true });
  await main().getByRole("button", { name: "Reset" }).click();
  await page.setViewportSize({ width: 1360, height: 900 });
  await openProfile();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/profile-desktop.png`, fullPage: true });

  // --- Isolation: B's settings are separate, and B can't change A's ---------------------------------------------------------
  check("sign out A", await signOut());
  const bob = await register("Bob");
  const bobMe = await openProfile();
  check("user B starts with own defaults (USD, own name)", bobMe.uid !== after.uid && bobMe.currency.code === "USD" && bobMe.display_name === "Bob Tester" && bob.uid === bobMe.uid);
  await field("currency").selectOption("EUR");
  await field("display_name").fill("Bob Changed");
  const bobSave = await save();
  check("user B saves own settings", bobSave.res.status() === 200);
  const unauth = await page.evaluate(async () => (await fetch("/api/users/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currency: "GBP" }) })).status);
  check("unauthenticated PATCH rejected (401)", unauth === 401, `HTTP ${unauth}`);
  const forged = await page.evaluate(async () => (await fetch("/api/users/me", { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: "Bearer forged.token.value" }, body: JSON.stringify({ currency: "GBP" }) })).status);
  check("forged-token PATCH rejected (401)", forged === 401, `HTTP ${forged}`);
  const uidInBody = await page.evaluate(async () => (await fetch("/api/users/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uid: "someone-else", currency: "GBP" }) })).status);
  check("no way to target another user's profile (no token -> 401)", uidInBody === 401);
  check("sign out B", await signOut());
  check("log back in as A", await login("Alice"));
  const aAgain = await openProfile();
  check("A's settings unchanged by B", aAgain.display_name === "Alice Updated" && aAgain.currency.code === "MAD" && aAgain.timezone === TZ);
  const aSavings = await dashboardSavings();
  check("A's savings unchanged (12.5 MAD)", aSavings.api.saved_value === 12.5 && aSavings.api.currency === "MAD");

  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
