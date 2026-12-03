// UseItUp M3 inventory E2E against the REAL backend + Firebase.
// Usage: node inventory.e2e.mjs <runId> <screenshotDir>
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";

const BASE = E2E.base;
const RUN = E2E.runId;
const SHOTS = E2E.shots;
const TZ = "Africa/Casablanca";
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (label, ok, info = "") => {
  results.push(!!ok);
  console.log(`[${ok ? "PASS" : "FAIL"}] ${label}${info ? " - " + info : ""}`);
};
const pathOf = (page) => new URL(page.url()).pathname;
async function visible(locator, timeout = 15000) {
  try { await locator.waitFor({ state: "visible", timeout }); return true; } catch { return false; }
}
async function gone(locator, timeout = 15000) {
  try { await locator.waitFor({ state: "detached", timeout }); return true; } catch { return false; }
}
async function waitPath(page, p, timeout = 15000) {
  try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; }
}
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function register(page, who) {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill(`${who} Tester`);
  await page.getByLabel("Email").fill(`e2e-${RUN}-${who.toLowerCase()}@example.com`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  return waitPath(page, "/");
}
const cardNames = (page) => page.locator('[data-testid="food-card"] a').allInnerTexts();
async function waitCards(page, expected, timeout = 15000) {
  const start = Date.now();
  let names = [];
  while (Date.now() - start < timeout) {
    names = await cardNames(page);
    if (JSON.stringify(names) === JSON.stringify(expected)) return { ok: true, names };
    await page.waitForTimeout(200);
  }
  return { ok: false, names };
}

const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const context = await browser.newContext({ timezoneId: TZ, viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const dialog = () => page.getByRole("dialog");

try {
  check("register user A", await register(page, "Alice"));

  // --- Empty state --------------------------------------------------------------
  const summaryRes = page.waitForResponse((r) => r.url().includes("/api/dashboard/summary") && r.status() === 200);
  await page.goto(`${BASE}/inventory`);
  const today = (await (await summaryRes).json()).today;
  check("empty inventory state", await visible(page.getByText("Your kitchen is empty")));
  check("empty Eat First state", await visible(page.getByText("Nothing urgent right now.")));

  // --- Validation (client) --------------------------------------------------------
  await page.goto(`${BASE}/inventory/new`);
  const purchase = page.locator('input[name="purchase_date"]');
  check("purchase date defaults to today in profile time zone", (await purchase.inputValue()) === today, `value=${await purchase.inputValue()} backend today=${today}`);
  await page.locator('input[name="price"]').fill("abc");
  await page.locator('input[name="barcode"]').fill("12ab");
  await page.locator('input[name="expiration_date"]').fill(addDays(today, -3));
  await page.getByRole("button", { name: "Save item" }).click();
  check("client validation: name required", await visible(page.getByText("Please enter a product name.")));
  check("client validation: price format", await visible(page.getByText("Enter a price like 3.49 (up to 3 decimals).")));
  check("client validation: barcode digits", await visible(page.getByText("A barcode has 6 to 14 digits.")));
  check("client validation: date order", await visible(page.getByText("The expiration date can't be before the purchase date.")));

  // --- Validation (server 422 shown on the field) ---------------------------------
  await page.route("**/api/foods", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: { code: "validation_error", message: "Some fields are invalid.", details: [{ field: "name", message: "Server rejected this name." }] } }) })
      : route.continue());
  await page.getByLabel("Product name").fill("Valid name");
  await page.locator('input[name="price"]').fill("");
  await page.locator('input[name="barcode"]').fill("");
  await page.locator('input[name="expiration_date"]').fill("");
  await page.getByRole("button", { name: "Save item" }).click();
  check("server 422 message shown next to the field", await visible(page.getByText("Server rejected this name.")));
  await page.unroute("**/api/foods");

  // --- Add items through the UI ------------------------------------------------------
  async function addItem({ name, category, exp, purchase: p, bestBefore, price, another }) {
    await page.getByLabel("Product name").fill(name);
    if (category) await page.getByRole("radio", { name: category, exact: true }).click();
    if (bestBefore) await page.getByRole("radio", { name: "Best before" }).click();
    if (p) await page.locator('input[name="purchase_date"]').fill(p);
    await page.locator('input[name="expiration_date"]').fill(exp ?? "");
    if (price) await page.locator('input[name="price"]').fill(price);
    const created = page.waitForResponse((r) => r.url().endsWith("/api/foods") && r.request().method() === "POST");
    await page.getByRole("button", { name: another ? "Save & add another" : "Save item" }).click();
    const res = await created;
    return { status: res.status(), body: await res.json() };
  }
  await page.goto(`${BASE}/inventory/new`);
  const items = [
    { name: "Fresh salmon", category: "Fish & seafood", exp: addDays(today, 1), price: "12.50", another: true },
    { name: "Greek yogurt", category: "Dairy", exp: addDays(today, 3), bestBefore: true, another: true },
    { name: "Old cheese", category: "Dairy", exp: addDays(today, -2), purchase: addDays(today, -9), price: "4.20", another: true },
    { name: "Pasta", category: "Grains & pasta", exp: addDays(today, 30), price: "1.20", another: true },
    { name: "Rice", category: "Grains & pasta", another: true },
    { name: "Carrots", category: "Vegetables", exp: addDays(today, 5), another: false },
  ];
  const created = {};
  for (const item of items) {
    const { status, body } = await addItem(item);
    created[item.name] = body;
    if (status !== 201) check(`add ${item.name}`, false, `HTTP ${status}`);
  }
  check("6 items created via the form (HTTP 201)", Object.keys(created).length === 6);
  check("price sent as exact decimal", created["Fresh salmon"].price === 12.5 && created["Pasta"].price === 1.2);
  check("best-before saved", created["Greek yogurt"].date_type === "best_before");
  check("default date type is use-by", created["Fresh salmon"].date_type === "use_by");
  check("after Save, redirected to inventory", await waitPath(page, "/inventory"));

  // --- List matches the API exactly (order, reasons, priorities) --------------------------
  const listRes = await page.waitForResponse((r) => /\/api\/foods(\?|$)/.test(r.url()) && r.request().method() === "GET").catch(() => null);
  await page.reload();
  const api = await (await page.waitForResponse((r) => /\/api\/foods$/.test(r.url()) && r.request().method() === "GET")).json();
  const apiOrder = api.items.map((f) => f.name);
  const ui = await waitCards(page, apiOrder);
  check("card order matches backend order", ui.ok, ui.names.join(", "));
  check("backend order is by urgency", JSON.stringify(apiOrder) === JSON.stringify(["Old cheese", "Fresh salmon", "Greek yogurt", "Carrots", "Pasta", "Rice"]), apiOrder.join(", "));
  let reasonsOk = true;
  for (const f of api.items) {
    if (!(await visible(page.locator('[data-testid="food-card"]', { hasText: f.name }).getByText(f.reason, { exact: true }), 3000))) reasonsOk = false;
  }
  check("every card shows the backend's reason text", reasonsOk);
  check("expired use-by card shows backend caution",
    await visible(page.locator('[data-testid="food-card"]', { hasText: "Old cheese" }).getByText("Do not eat this item", { exact: false })));
  check("money formatted in profile currency", await visible(page.locator('[data-testid="food-card"]', { hasText: "Fresh salmon" }).getByText("$12.50")));
  void listRes;

  // --- Eat First + needs decision come from /api/dashboard/summary -------------------------
  await visible(page.locator('[data-testid="eat-first-card"]').first());
  const eatFirstNames = await page.locator('[data-testid="eat-first-card"] a').allInnerTexts();
  check("Eat First shows critical + high from backend", JSON.stringify(eatFirstNames) === JSON.stringify(["Fresh salmon", "Greek yogurt"]), eatFirstNames.join(", "));
  check("needs-decision banner for expired item", await visible(page.getByText("1 item is past its date")));
  await page.screenshot({ path: `${SHOTS}/inventory-desktop.png`, fullPage: true });

  // --- Search & filters (URL-synced) --------------------------------------------------------------
  await page.getByPlaceholder("Search by name or barcode").fill("yog");
  check("search filters via backend", (await waitCards(page, ["Greek yogurt"])).ok);
  check("search is in the URL", new URL(page.url()).searchParams.get("q") === "yog");
  await page.getByRole("button", { name: "Clear search" }).click();
  check("clearing search restores list", (await waitCards(page, apiOrder)).ok);
  await page.locator("select").first().selectOption("dairy");
  check("category filter (dairy)", (await waitCards(page, ["Old cheese", "Greek yogurt"])).ok);
  await page.getByRole("radio", { name: "Expired" }).click();
  check("status + category combined", (await waitCards(page, ["Old cheese"])).ok);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator("select").nth(1).selectOption("low");
  const low = await waitCards(page, ["Pasta"]);
  check("priority filter (low)", low.ok, `cards=[${low.names.join(", ")}] url=${page.url().split("/inventory")[1]}`);
  await page.goto(`${BASE}/inventory?q=zzzz`);
  check("no-results state", await visible(page.getByText("No matching food")));
  await page.getByRole("button", { name: "Clear filters" }).first().click();
  check("clear filters", (await waitCards(page, apiOrder)).ok);
  await page.getByText("1 item is past its date").click();
  check("banner opens ?status=expired", (await waitCards(page, ["Old cheese"])).ok && new URL(page.url()).searchParams.get("status") === "expired");

  // --- Edit (only changed fields are sent; clearing sends null) ---------------------------------------
  await page.goto(`${BASE}/inventory/${created["Pasta"].id}`);
  check("edit page loads item", await visible(page.getByRole("heading", { name: "Pasta", level: 1 })));
  await page.getByLabel("Product name").fill("Penne pasta");
  await page.locator('input[name="price"]').fill("");
  const patchReq = page.waitForRequest((r) => r.url().endsWith(`/api/foods/${created["Pasta"].id}`) && r.method() === "PATCH");
  await page.getByRole("button", { name: "Save changes" }).click();
  const body = (await patchReq).postDataJSON();
  check("PATCH sends only changed fields", JSON.stringify(body) === JSON.stringify({ name: "Penne pasta", price: null }), JSON.stringify(body));
  check("edit saved", await visible(page.getByText("Changes saved.")) && await visible(page.getByRole("heading", { name: "Penne pasta", level: 1 })));

  // --- Unsaved changes prompt --------------------------------------------------------------------------
  await page.getByLabel("Product name").fill("Penne pasta 2");
  await page.getByRole("link", { name: "Inventory" }).first().click();
  check("unsaved changes prompt appears", await visible(dialog().getByText("Leave without saving?")));
  await dialog().getByRole("button", { name: "Cancel" }).click();
  check("cancel keeps you on the page", pathOf(page) === `/inventory/${created["Pasta"].id}`);
  await page.getByRole("link", { name: "Inventory" }).first().click();
  await dialog().getByRole("button", { name: "Leave" }).click();
  check("leave navigates away", await waitPath(page, "/inventory"));

  // --- Consume from Eat First (with confirmation) -------------------------------------------------------
  await page.locator('[data-testid="eat-first-card"]', { hasText: "Fresh salmon" }).getByRole("button", { name: "Ate it" }).click();
  check("consume asks for confirmation", await visible(dialog().getByText("Mark “Fresh salmon” as eaten?")));
  await dialog().getByRole("button", { name: "Mark as eaten" }).click();
  check("consume success toast", await visible(page.getByText("Marked “Fresh salmon” as eaten.")));
  check("Eat First refreshes from backend", await gone(page.locator('[data-testid="eat-first-card"]', { hasText: "Fresh salmon" })));
  check("card shows Eaten", await visible(page.locator('[data-testid="food-card"]', { hasText: "Fresh salmon" }).getByText("Eaten", { exact: true })));

  // --- Expired item: consume dialog shows caution; discard ---------------------------------------------
  const cheese = page.locator('[data-testid="food-card"]', { hasText: "Old cheese" });
  await cheese.getByRole("button", { name: "Ate it" }).click();
  check("expired consume dialog shows the safety caution",
    await visible(dialog().getByText("UseItUp does not recommend eating food that is past its date", { exact: false })) &&
    await visible(dialog().getByText("Do not eat this item", { exact: false })));
  await dialog().getByRole("button", { name: "Cancel" }).click();
  await cheese.getByRole("button", { name: "Discard" }).click();
  check("discard confirmation", await visible(dialog().getByText("Discard “Old cheese”?")));
  await dialog().getByRole("button", { name: "Discard it" }).click();
  check("discard toast", await visible(page.getByText("Recorded “Old cheese” as wasted.")));
  check("needs-decision banner disappears", await gone(page.getByText("1 item is past its date")));

  // --- Delete via menu --------------------------------------------------------------------------------------
  await page.locator('[data-testid="food-card"]', { hasText: "Rice" }).getByRole("button", { name: "More actions for Rice" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  check("delete confirmation", await visible(dialog().getByText("Delete “Rice”?")));
  await dialog().getByRole("button", { name: "Delete" }).click();
  check("deleted item removed", await gone(page.locator('[data-testid="food-card"]', { hasText: "Rice" })));
  const status404 = await page.evaluate(async (id) => (await fetch(`/api/foods/${id}`)).status, created["Rice"].id);
  check("deleted item no longer exists for unauthenticated fetch either (401/404)", status404 === 401 || status404 === 404, `HTTP ${status404}`);

  // --- 503 on list: error state + retry, no sign-out ------------------------------------------------------------
  await page.route(/\/api\/foods(\?.*)?$/, (r) => r.request().method() === "GET"
    ? r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "service_unavailable", message: "Temporarily unavailable." } }) })
    : r.continue());
  await page.reload();
  check("list error state with retry", await visible(page.getByRole("button", { name: "Try again" }).first()) && pathOf(page) === "/inventory");
  await page.unroute(/\/api\/foods(\?.*)?$/);
  await page.getByRole("button", { name: "Try again" }).first().click();
  check("retry recovers the list", await visible(page.locator('[data-testid="food-card"]').first()));

  // --- Screenshots: mobile ---------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/inventory`);
  await visible(page.locator('[data-testid="food-card"]').first());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/inventory-mobile.png`, fullPage: true });
  await page.goto(`${BASE}/inventory/new`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/add-mobile.png`, fullPage: false });
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto(`${BASE}/inventory/${created["Greek yogurt"].id}`);
  await visible(page.getByRole("heading", { name: "Greek yogurt", level: 1 }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/edit-desktop.png`, fullPage: false });

  // --- User isolation: user B sees nothing of A ---------------------------------------------------------------------
  const aliceFoodId = created["Greek yogurt"].id;
  await page.goto(`${BASE}/profile`);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await waitPath(page, "/login");
  check("register user B", await register(page, "Bob"));
  await page.goto(`${BASE}/inventory`);
  check("user B: empty inventory", await visible(page.getByText("Your kitchen is empty")));
  check("user B: no Eat First items", await visible(page.getByText("Nothing urgent right now.")));
  await page.goto(`${BASE}/inventory?q=yogurt`);
  check("user B: search finds nothing of A's", await visible(page.getByText("No matching food")));
  await page.goto(`${BASE}/inventory/${aliceFoodId}`);
  check("user B: A's item URL shows 'Item not found'", await visible(page.getByText("Item not found")));

  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
