// UseItUp M4 dashboard + notifications E2E against the REAL backend + Firebase.
// Usage: node dashboard.e2e.mjs <runId> <screenshotDir>
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";

const BASE = E2E.base;
const RUN = E2E.runId;
const SHOTS = E2E.shots;
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (label, ok, info = "") => {
  results.push(!!ok);
  console.log(`[${ok ? "PASS" : "FAIL"}] ${label}${info ? " - " + info : ""}`);
};
async function visible(l, timeout = 15000) { try { await l.waitFor({ state: "visible", timeout }); return true; } catch { return false; } }
async function waitPath(page, p, timeout = 15000) { try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; } }
async function eventually(fn, expected, timeout = 15000) {
  const start = Date.now(); let last;
  while (Date.now() - start < timeout) { last = await fn(); if (JSON.stringify(last) === JSON.stringify(expected)) return { ok: true, last }; await new Promise((r) => setTimeout(r, 200)); }
  return { ok: false, last };
}
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const context = await browser.newContext({ timezoneId: "Africa/Casablanca", viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const dialog = () => page.getByRole("dialog");

// Desktop sidebar badge (number of unread reminders; 0 when hidden)
async function badge() {
  const text = await page.locator('aside nav a[href="/notifications"]').innerText().catch(() => "");
  const m = text.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}
async function register(who) {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill(`${who} Tester`);
  await page.getByLabel("Email").fill(`e2e-${RUN}-${who.toLowerCase()}@example.com`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Create account" }).click();
  await saved; // let the profile (name + time zone) be saved before navigating
  return waitPath(page, "/");
}
async function summaryOnLoad(url = `${BASE}/`) {
  const res = page.waitForResponse((r) => r.url().includes("/api/dashboard/summary") && r.status() === 200);
  await page.goto(url);
  return (await res).json();
}
async function notificationsOnLoad() {
  const res = page.waitForResponse((r) => r.url().endsWith("/api/notifications") && r.request().method() === "GET" && r.status() === 200);
  await page.goto(`${BASE}/notifications`);
  const body = await (await res).json();
  await visible(page.locator('[data-testid="notification"]').first(), 5000);
  return body;
}
const texts = (sel) => page.locator(sel).allInnerTexts();

try {
  check("register user A", await register("Alice"));

  // --- Empty dashboard ---------------------------------------------------------------
  const empty = await summaryOnLoad();
  const today = empty.today;
  check("empty dashboard shows the getting-started guide", await visible(page.getByText("Get started in three steps")));
  check("greeting uses the profile name", await visible(page.getByRole("heading", { name: /, Alice$/ })));
  check("hero savings $0.00 in USD", (await page.getByTestId("hero-saved").innerText()) === "$0.00");
  check("no unread badge", (await badge()) === 0);

  // --- Add food (real form) -----------------------------------------------------------
  await page.goto(`${BASE}/inventory/new`);
  const items = [
    { name: "Greek yogurt", exp: addDays(today, 0), price: "2.49" },
    { name: "Fresh salmon", exp: addDays(today, 1), price: "12.50" },
    { name: "Herbs", exp: addDays(today, 3) },
    { name: "Old cheese", exp: addDays(today, -2), purchase: addDays(today, -9), price: "4.20" },
    { name: "Carrots", exp: addDays(today, 5) },
    { name: "Pasta", exp: addDays(today, 30), price: "1.20", last: true },
  ];
  const ids = {};
  for (const it of items) {
    await page.getByLabel("Product name").fill(it.name);
    if (it.purchase) await page.locator('input[name="purchase_date"]').fill(it.purchase);
    await page.locator('input[name="expiration_date"]').fill(it.exp);
    if (it.price) await page.locator('input[name="price"]').fill(it.price);
    const res = page.waitForResponse((r) => r.url().endsWith("/api/foods") && r.request().method() === "POST");
    await page.getByRole("button", { name: it.last ? "Save item" : "Save & add another" }).click();
    ids[it.name] = (await (await res).json()).id;
  }
  check("6 items added", Object.keys(ids).length === 6);
  check("badge updates after adding (provider refresh)", (await eventually(badge, 3)).ok, `badge=${await badge()}`);

  // --- Dashboard numbers equal the API ------------------------------------------------------
  const s = await summaryOnLoad();
  await visible(page.getByTestId("stat-active"));
  const stats = {
    active: Number(await page.getByTestId("stat-active").innerText()),
    approaching: Number(await page.getByTestId("stat-approaching").innerText()),
    consumed: Number(await page.getByTestId("stat-consumed").innerText()),
    wasted: Number(await page.getByTestId("stat-wasted").innerText()),
  };
  check("stat tiles match API summary",
    stats.active === s.summary.active_count && stats.approaching === s.summary.approaching_count &&
    stats.consumed === s.summary.consumed_count && stats.wasted === s.summary.wasted_count, JSON.stringify(stats));
  check("expected counts (5 active, 3 expiring soon)", stats.active === 5 && stats.approaching === 3);
  check("hero headline from backend counts", await visible(page.getByText("3 items", { exact: true })));
  const eatFirst = await texts('[data-testid="eat-first-card"] a');
  check("Eat First = API eat_first (order kept)", JSON.stringify(eatFirst) === JSON.stringify(s.eat_first.map((f) => f.name)), eatFirst.join(", "));
  check("needs-decision banner", await visible(page.getByText("1 item is past its date")));
  const comingUp = await texts('[data-testid="coming-up"] [data-testid="row-name"]');
  check("Coming up = API coming_up", JSON.stringify(comingUp) === JSON.stringify(s.coming_up.map((f) => f.name)), comingUp.join(", "));
  const recent = await texts('[data-testid="recently-added"] [data-testid="row-name"]');
  check("Recently added = API recently_added", JSON.stringify(recent) === JSON.stringify(s.recently_added.map((f) => f.name)), recent.join(", "));
  check("unread badge = API unread_notifications", (await badge()) === s.unread_notifications && s.unread_notifications === 3, `badge=${await badge()} api=${s.unread_notifications}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/dashboard-desktop.png`, fullPage: true });

  // --- Notifications: creation, messages, no duplicates ---------------------------------------
  const n1 = await notificationsOnLoad();
  const uiMessages = await page.getByTestId("notification-message").allInnerTexts();
  check("3 reminders (today, tomorrow, soon)", n1.items.length === 3 && JSON.stringify(n1.items.map((n) => n.kind).sort()) === JSON.stringify(["soon", "today", "tomorrow"]));
  check("UI shows backend messages (same order)", JSON.stringify(uiMessages) === JSON.stringify(n1.items.map((n) => n.message)), uiMessages.join(" | "));
  const n2 = await notificationsOnLoad();
  await summaryOnLoad();
  const n3 = await notificationsOnLoad();
  check("no duplicates after repeated syncs", n2.items.length === 3 && n3.items.length === 3 && (await page.getByTestId("notification").count()) === 3);

  // --- Mark one as read ---------------------------------------------------------------------------
  const herbs = n3.items.find((n) => n.food_id === ids["Herbs"]);
  await page.getByRole("button", { name: `Mark as read: ${herbs.message}` }).click();
  check("mark as read updates the badge (3 -> 2)", (await eventually(badge, 2)).ok);
  check("row shows as read", (await eventually(async () => page.locator(`[data-testid="notification"][data-read="true"]`).count(), 1)).ok);
  const n4 = await notificationsOnLoad();
  check("read state persisted in Firestore", n4.items.find((n) => n.id === herbs.id)?.read === true && n4.unread_count === 2);
  await page.getByRole("radio", { name: /Unread/ }).click();
  check("Unread filter shows 2", (await eventually(async () => page.getByTestId("notification").count(), 2)).ok);
  await page.getByRole("radio", { name: /All/ }).click();

  // --- Open a reminder: goes to the item and marks it read -------------------------------------------
  const salmonNote = n4.items.find((n) => n.food_id === ids["Fresh salmon"]);
  await page.getByRole("button", { name: salmonNote.message }).first().click();
  check("opening a reminder navigates to the item", await waitPath(page, `/inventory/${ids["Fresh salmon"]}`));
  check("opening a reminder marks it read (badge 1)", (await eventually(badge, 1)).ok, `badge=${await badge()}`);

  // --- Mark all as read -----------------------------------------------------------------------------------
  await notificationsOnLoad();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  check("mark all as read clears the badge", (await eventually(badge, 0)).ok);
  const n5 = await notificationsOnLoad();
  check("all reminders read in backend", n5.unread_count === 0 && n5.items.every((n) => n.read));
  check("'Mark all as read' hidden when nothing unread", !(await page.getByRole("button", { name: "Mark all as read" }).isVisible()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/notifications-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1360, height: 900 });

  // --- Consume from the dashboard: savings update --------------------------------------------------------
  await summaryOnLoad();
  await page.locator('[data-testid="eat-first-card"]', { hasText: "Fresh salmon" }).getByRole("button", { name: "Ate it" }).click();
  await dialog().getByRole("button", { name: "Mark as eaten" }).click();
  check("hero savings update to $12.50", (await eventually(async () => page.getByTestId("hero-saved").innerText(), "$12.50")).ok);
  check("eaten tile = 1", (await eventually(async () => page.getByTestId("stat-consumed").innerText(), "1")).ok);
  check("impact snapshot saved = $12.50", (await eventually(async () => page.getByTestId("impact-saved").innerText(), "$12.50")).ok);
  const n6 = await notificationsOnLoad();
  check("reminders for the eaten item removed by backend", !n6.items.some((n) => n.food_id === ids["Fresh salmon"]), `${n6.items.length} left`);

  // --- Discard the expired item: waste stats update --------------------------------------------------------
  await page.goto(`${BASE}/inventory?status=expired`);
  await page.locator('[data-testid="food-card"]', { hasText: "Old cheese" }).getByRole("button", { name: "Discard" }).click();
  await dialog().getByRole("button", { name: "Discard it" }).click();
  await visible(page.getByText("Recorded “Old cheese” as wasted."));
  await summaryOnLoad();
  check("wasted tile = 1 with waste rate", (await eventually(async () => page.getByTestId("stat-wasted").innerText(), "1")).ok && await visible(page.getByText("50% of finished food")));
  check("impact snapshot wasted = $4.20", (await page.getByTestId("impact-wasted").innerText()) === "$4.20");
  check("banner gone after discard", !(await page.getByText("1 item is past its date").isVisible()));

  // --- New urgent item creates a new reminder + badge ------------------------------------------------------------
  await page.goto(`${BASE}/inventory/new`);
  await page.getByLabel("Product name").fill("Milk");
  await page.locator('input[name="expiration_date"]').fill(addDays(today, 1));
  await page.getByRole("button", { name: "Save item" }).click();
  await waitPath(page, "/inventory");
  check("new item -> new unread reminder -> badge 1", (await eventually(badge, 1)).ok, `badge=${await badge()}`);

  // --- Error state ----------------------------------------------------------------------------------------------------
  await page.route("**/api/dashboard/summary", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "service_unavailable", message: "Temporarily unavailable." } }) }));
  await page.goto(`${BASE}/`);
  check("dashboard error state", await visible(page.getByText("We couldn't load your dashboard")));
  await page.unroute("**/api/dashboard/summary");
  await page.getByRole("button", { name: "Try again" }).click();
  check("dashboard retry recovers", await visible(page.getByTestId("hero-saved")));

  // --- Mobile dashboard screenshot ---------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 });
  await summaryOnLoad();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/dashboard-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1360, height: 900 });

  // --- Isolation ---------------------------------------------------------------------------------------------------------------
  await page.goto(`${BASE}/profile`);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await waitPath(page, "/login");
  check("register user B", await register("Bob"));
  const b = await summaryOnLoad();
  check("user B: empty dashboard + $0.00", b.summary.active_count === 0 && b.savings.saved_value === 0 && await visible(page.getByText("Get started in three steps")) && (await page.getByTestId("hero-saved").innerText()) === "$0.00");
  const bn = await (async () => { const res = page.waitForResponse((r) => r.url().endsWith("/api/notifications") && r.status() === 200); await page.goto(`${BASE}/notifications`); return (await res).json(); })();
  check("user B: no reminders, no badge", bn.items.length === 0 && await visible(page.getByText("You're all caught up")) && (await badge()) === 0);

  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
