// UseItUp M7 barcode scanning E2E: real camera pipeline (fake video device), real
// backend, real Open Food Facts, real Firebase. Usage: node scan.e2e.mjs <runId> <shots> [baseUrl]
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RUN = E2E.runId;
const SHOTS = E2E.shots;
const BASE = E2E.base;
const HTTPS_ONLY = BASE.startsWith("https://"); // HTTPS/LAN smoke mode
const HERE = path.dirname(fileURLToPath(import.meta.url));
const VIDEO = E2E.barcodeVideo;
const CHROME = E2E.chrome;
const EMAIL = `e2e-${RUN}-scan@example.com`;
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (l, ok, info = "") => { results.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${l}${info ? " - " + info : ""}`); };
async function visible(l, timeout = 15000) { try { await l.waitFor({ state: "visible", timeout }); return true; } catch { return false; } }
async function waitPath(page, p, timeout = 20000) { try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; } }
const result = (page) => page.getByTestId("lookup-result");
async function status(page, expected, timeout = 25000) {
  try { await page.locator(`[data-testid="lookup-result"][data-status="${expected}"]`).waitFor({ timeout }); return true; } catch { return false; }
}

const cameraBrowser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${VIDEO}`],
});
const plainBrowser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--use-fake-device-for-media-stream"] }); // a camera exists, but the permission prompt is not auto-accepted
const pageErrors = [];

async function newPage(browser, init) {
  const ctx = await browser.newContext({ timezoneId: "Africa/Casablanca", viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
  return page;
}
async function register(page) {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill("Scan Tester");
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Create account" }).click();
  await saved;
  return waitPath(page, "/");
}
async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Email").fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  return waitPath(page, "/");
}
async function openAdd(page) {
  await page.goto(`${BASE}/inventory/new`);
  await page.getByRole("button", { name: "Scan", exact: true }).waitFor();
}
async function typeLookup(page, code) {
  await page.locator('input[name="barcode"]').fill(code);
  await page.getByRole("button", { name: "Look up" }).first().click();
}
const nameValue = (page) => page.locator('input[name="name"]').inputValue();
const checkedCategory = (page) => page.locator('[role="radiogroup"][aria-label="Category"] [aria-checked="true"]').innerText();

try {
  // ======================= 1. Camera scan (fake camera shows the Nutella barcode) =======================
  const page = await newPage(cameraBrowser);
  check("register test account", HTTPS_ONLY ? await register(page) : await register(page));
  await openAdd(page);
  const lookupReq = page.waitForRequest((r) => r.url().includes("/api/products/barcode/3017620422003"), { timeout: 30000 });
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  check("scanner dialog opens with live camera preview", await visible(page.getByTestId("scanner-video")) && await visible(page.getByText("Scan a barcode")));
  await page.waitForTimeout(800);
  if (SHOTS && !HTTPS_ONLY) await page.screenshot({ path: `${SHOTS}/scanner-desktop.png` });
  const req = await lookupReq.then((r) => r, () => null);
  check("camera decodes EAN-13 and calls the backend lookup", !!req, req ? new URL(req.url()).pathname : "no request");
  check("scanner closes after a successful scan", await page.getByTestId("scanner-video").waitFor({ state: "detached", timeout: 10000 }).then(() => true, () => false));
  check("real Open Food Facts result shown", await status(page, "found") && (await result(page).innerText()).includes("Nutella"), (await result(page).innerText().catch(() => "")).split("\n").slice(0, 3).join(" | "));
  check("barcode field filled with the scanned code", (await page.locator('input[name="barcode"]').inputValue()) === "3017620422003");
  check("name prefilled", (await nameValue(page)) === "Nutella");
  check("category prefilled (Condiments & spreads)", (await checkedCategory(page)).includes("Condiments"));
  check("product photo prefilled (https)", await visible(page.getByTestId("product-photo")) && (await page.getByTestId("product-photo").locator("img").getAttribute("src")).startsWith("https://"));
  check("filled-fields summary + date/price reminder", (await page.getByTestId("lookup-filled").innerText()).startsWith("Filled in: name, category and photo.") && (await page.getByTestId("lookup-filled").innerText()).includes("Add the date and price"));
  check("date and price NOT invented", (await page.locator('input[name="expiration_date"]').inputValue()) === "" && (await page.locator('input[name="price"]').inputValue()) === "");

  if (HTTPS_ONLY) throw new Error("__https_done__");

  // Save the scanned product with the user's date + price
  const today = await page.locator('input[name="purchase_date"]').inputValue();
  const [y, m, d] = today.split("-").map(Number);
  await page.locator('input[name="expiration_date"]').fill(new Date(Date.UTC(y, m - 1, d + 10)).toISOString().slice(0, 10));
  await page.locator('input[name="price"]').fill("4.99");
  const post = page.waitForRequest((r) => r.url().endsWith("/api/foods") && r.method() === "POST");
  await page.getByRole("button", { name: "Save item" }).click();
  const body = (await post).postDataJSON();
  check("saved item carries barcode, category, photo + user's price/date",
    body.barcode === "3017620422003" && body.name === "Nutella" && body.category === "condiments" && String(body.image_url).startsWith("https://") && body.price === "4.99" && !!body.expiration_date, JSON.stringify({ ...body, image_url: body.image_url ? "https://…" : null }));
  await waitPath(page, "/inventory");
  check("inventory card shows the product photo", await visible(page.locator('[data-testid="food-card"]', { hasText: "Nutella" }).locator('img[src^="https://"]')));

  // ======================= 2. Never overwrite what the user entered =======================
  await openAdd(page);
  await page.locator('input[name="name"]').fill("My hazelnut spread");
  await page.getByRole("radio", { name: "Snacks", exact: true }).click();
  await typeLookup(page, "3017620422003");
  check("lookup with user data: found", await status(page, "found"));
  check("user's name kept", (await nameValue(page)) === "My hazelnut spread");
  check("user's category kept", (await checkedCategory(page)).includes("Snacks"));
  check("only the empty photo was filled", (await page.getByTestId("lookup-filled").innerText()).startsWith("Filled in: photo."));
  await page.getByRole("button", { name: "Remove" }).click();
  check("photo can be removed", !(await page.getByTestId("product-photo").isVisible()));
  await typeLookup(page, "3017620422003");
  await status(page, "found");
  check("removed photo is not re-added (user choice respected)", !(await page.getByTestId("product-photo").isVisible()) && (await page.getByTestId("lookup-filled").innerText()).startsWith("Nothing was changed"));

  // ======================= 3. Product with missing information =======================
  await openAdd(page);
  await typeLookup(page, "2000000000008");
  check("partial product found", await status(page, "found"));
  check("name filled, category left as Other (OFF has none)", (await nameValue(page)) === "Pecorino biologico" && (await checkedCategory(page)).includes("Other"));
  check("summary lists only what was filled", (await page.getByTestId("lookup-filled").innerText()).startsWith("Filled in: name and photo."));

  // ======================= 4. Unknown barcode -> manual entry, barcode kept =======================
  await openAdd(page);
  await typeLookup(page, "0000000000017");
  check("unknown barcode: clear not-found message", await status(page, "not-found") && (await result(page).innerText()).includes("No match for 0000000000017"));
  await page.locator('input[name="name"]').fill("Market cheese");
  const post2 = page.waitForRequest((r) => r.url().endsWith("/api/foods") && r.method() === "POST");
  await page.getByRole("button", { name: "Save item" }).click();
  const body2 = (await post2).postDataJSON();
  check("manual item saved with the unknown barcode", body2.barcode === "0000000000017" && body2.name === "Market cheese" && body2.image_url === null);

  // ======================= 5. Invalid input, Enter key, errors =======================
  await openAdd(page);
  let barcodeCalls = 0;
  page.on("request", (r) => { if (r.url().includes("/api/products/barcode/")) barcodeCalls++; });
  await typeLookup(page, "12ab");
  check("invalid barcode rejected without calling the API", await visible(page.getByText("A barcode has 6 to 14 digits.")) && barcodeCalls === 0);
  await page.locator('input[name="barcode"]').fill("5449000000996");
  await page.locator('input[name="barcode"]').press("Enter");
  check("Enter in the barcode field looks up (does not submit the form)", await status(page, "found") && new URL(page.url()).pathname === "/inventory/new" && (await nameValue(page)).toLowerCase().includes("coca"));
  check("beverage category from OFF", (await checkedCategory(page)).includes("Beverages"));

  await openAdd(page);
  await page.route("**/api/products/barcode/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "product_lookup_unavailable", message: "Product lookup is temporarily unavailable. You can enter it manually." } }) }));
  await typeLookup(page, "3017620422003");
  check("lookup service down: friendly message + Retry", await status(page, "error") && (await result(page).innerText()).includes("temporarily unavailable"));
  await page.unroute("**/api/products/barcode/**");
  await result(page).getByRole("button", { name: "Retry" }).click();
  check("Retry recovers", await status(page, "found"));
  await page.route("**/api/products/barcode/**", (r) => r.abort("failed"));
  await typeLookup(page, "3017620422003");
  check("network failure: message + Retry, still signed in", await status(page, "error") && new URL(page.url()).pathname === "/inventory/new");
  await page.unroute("**/api/products/barcode/**");

  // ======================= 6. Manual entry inside the scanner (camera still starting) =======================
  const slow = await newPage(cameraBrowser, "navigator.mediaDevices.getUserMedia = () => new Promise(() => {});");
  await login(slow);
  await openAdd(slow);
  await slow.locator('input[name="name"]').fill("Should never be saved by Enter");
  let foodPosts = 0;
  slow.on("request", (r) => { if (r.url().endsWith("/api/foods") && r.method() === "POST") foodPosts++; });
  await slow.getByRole("button", { name: "Scan", exact: true }).click();
  await slow.getByRole("dialog").locator('input[name="manual_barcode"]').fill("123");
  await slow.getByRole("dialog").locator('input[name="manual_barcode"]').press("Enter");
  await slow.waitForTimeout(1500);
  check("regression: Enter in the scanner's code box does not submit the food form", foodPosts === 0 && new URL(slow.url()).pathname === "/inventory/new" && await visible(slow.getByRole("dialog").getByText("A barcode has 6 to 14 digits.")), `food POSTs=${foodPosts}`);
  check("camera starting state shown", await visible(slow.getByText("Starting the camera")));
  const sdlg = slow.getByRole("dialog");
  await sdlg.locator('input[name="manual_barcode"]').fill("5449000000996");
  await sdlg.getByRole("button", { name: "Look up" }).click();
  check("typed code in the scanner dialog looks up and closes it", await status(slow, "found") && (await slow.locator('input[name="barcode"]').inputValue()) === "5449000000996" && !(await slow.getByRole("dialog").isVisible()));
  await slow.context().close();
  // ======================= 7. Camera denied (no auto-accept) =======================
  const denied = await newPage(plainBrowser);
  check("login (camera-denied browser)", await login(denied));
  await openAdd(denied);
  await denied.getByRole("button", { name: "Scan", exact: true }).click();
  check("permission denied: clear message", await visible(denied.getByTestId("camera-problem")) && (await denied.getByTestId("camera-problem").getAttribute("data-problem")) === "permission", await denied.getByTestId("camera-problem").getAttribute("data-problem").catch(() => "none"));
  await denied.getByRole("dialog").locator('input[name="manual_barcode"]').fill("3017620422003");
  await denied.getByRole("dialog").getByRole("button", { name: "Look up" }).click();
  check("permission denied: manual fallback works", await status(denied, "found"));
  await denied.setViewportSize({ width: 390, height: 844 });
  await denied.getByRole("button", { name: "Scan", exact: true }).click();
  await visible(denied.getByTestId("camera-problem"));
  await denied.waitForTimeout(400);
  if (SHOTS) await denied.screenshot({ path: `${SHOTS}/scanner-denied-mobile.png` });
  await denied.keyboard.press("Escape");

  // ======================= 8. Other camera failures (simulated browser APIs) =======================
  const sims = [
    ["no camera", "no-camera", "navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('none', 'NotFoundError'));"],
    ["camera busy", "busy", "navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('busy', 'NotReadableError'));"],
    ["no camera API", "unsupported", "Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });"],
    ["insecure origin", "insecure", "Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });"],
  ];
  for (const [label, expected, script] of sims) {
    const p = await newPage(cameraBrowser, script);
    await login(p);
    await openAdd(p);
    await p.getByRole("button", { name: "Scan", exact: true }).click();
    const got = await visible(p.getByTestId("camera-problem")) ? await p.getByTestId("camera-problem").getAttribute("data-problem") : "none";
    check(`${label}: explained, with manual entry available`, got === expected && await p.getByRole("dialog").locator('input[name="manual_barcode"]').isVisible(), `problem=${got}`);
    await p.context().close();
  }

  // ======================= 9. Mobile layout =======================
  await page.setViewportSize({ width: 390, height: 844 });
  await openAdd(page);
  await typeLookup(page, "3017620422003");
  await status(page, "found");
  await page.waitForTimeout(500);
  const o = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
  check("mobile 390px: no horizontal overflow on Add food", o.scroll <= o.vw, `scrollWidth=${o.scroll} viewport=${o.vw}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/add-scan-mobile.png`, fullPage: false });
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await visible(page.getByTestId("scanner-video"));
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/scanner-mobile.png` });

  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  if (String(error?.message) !== "__https_done__") check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
  else check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} finally {
  await cameraBrowser.close();
  await plainBrowser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
