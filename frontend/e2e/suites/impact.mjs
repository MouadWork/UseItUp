// UseItUp M5 Impact page E2E against the REAL backend + Firebase.
// Usage: node impact.e2e.mjs <runId> <screenshotDir>
import { chromium } from "playwright-core";
import { E2E } from "../lib/config.mjs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const BASE = E2E.base;
const RUN = E2E.runId;
const SHOTS = E2E.shots;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BACKEND = E2E.backendDir;
const PASSWORD = `Pw-${randomBytes(12).toString("base64url")}`;
const results = [];
const check = (label, ok, info = "") => { results.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${label}${info ? " - " + info : ""}`); };
async function visible(l, timeout = 15000) { try { await l.waitFor({ state: "visible", timeout }); return true; } catch { return false; } }
async function waitPath(page, p, timeout = 15000) { try { await page.waitForURL((u) => new URL(u).pathname === p, { timeout }); return true; } catch { return false; } }
const usd = (v) => new Intl.NumberFormat("en", { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const pct = (r) => (r === null ? "—" : new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 }).format(r));
const tick = (iso, period) => { const [y, m, d] = iso.split("-").map(Number); return new Intl.DateTimeFormat("en", period === "week" ? { weekday: "short" } : { day: "numeric", month: "short" }).format(new Date(y, m - 1, d)); };

const browser = await chromium.launch({ executablePath: E2E.chrome, headless: true });
const context = await browser.newContext({ timezoneId: "Africa/Casablanca", viewport: { width: 1360, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const tid = (id) => page.getByTestId(id);
const txt = async (id) => (await tid(id).innerText()).trim();

async function register(who) {
  await page.goto(`${BASE}/register`);
  await page.getByLabel("Your name").fill(`${who} Tester`);
  await page.getByLabel("Email").fill(`e2e-${RUN}-${who.toLowerCase()}@example.com`);
  await page.locator('input[name="password"]').fill(PASSWORD);
  const saved = page.waitForResponse((r) => r.url().endsWith("/api/users/me") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Create account" }).click();
  const profile = await (await saved).json();
  await waitPath(page, "/");
  return profile;
}
async function openImpact(period) {
  const res = page.waitForResponse((r) => r.url().includes(`/api/dashboard/impact?period=${period}`) && r.status() === 200);
  await page.goto(`${BASE}/impact${period === "month" ? "?period=month" : ""}`);
  return (await res).json();
}

// Compare everything on the page with one API response.
async function verify(api, label) {
  const t = api.period_totals, a = api.all_time, s = api.summary;
  await visible(tid("period-saved"));
  check(`${label}: period saved = API`, (await txt("period-saved")) === usd(t.saved_value), await txt("period-saved"));
  check(`${label}: eaten/wasted counts = API`, (await txt("period-eaten")) === String(t.consumed_count) && (await txt("period-wasted")) === String(t.wasted_count));
  check(`${label}: value wasted = API`, (await txt("period-wasted-value")) === usd(t.wasted_value));
  check(`${label}: waste rate = API`, (await txt("waste-rate-tile")) === pct(s.waste_rate) && (await txt("waste-rate")) === pct(s.waste_rate));
  check(`${label}: all-time saved = API`, (await txt("alltime-saved")) === usd(a.saved_value));
  check(`${label}: all-time outcome = API`, (await txt("alltime-eaten")) === String(s.consumed_count) && (await txt("alltime-wasted")) === String(s.wasted_count) && (await txt("alltime-wasted-value")) === usd(a.wasted_value));
  const bd = { "bd-saved": a.saved_count, "bd-unvalued-saved": a.unvalued_saved_count, "bd-late": a.consumed_late_count, "bd-undated": a.consumed_undated_count, "bd-wasted": a.wasted_count, "bd-unvalued-wasted": a.unvalued_wasted_count };
  let bdOk = true; for (const [id, v] of Object.entries(bd)) if ((await txt(id)) !== String(v)) bdOk = false;
  check(`${label}: savings breakdown = API`, bdOk);
  check(`${label}: backend note shown`, (await txt("savings-note")) === a.note);
  const rows = await page.locator('[data-testid="impact-table"] tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)));
  const expected = api.timeline.map((d) => [d.day, String(d.consumed_count), String(d.wasted_count), usd(d.saved_value), usd(d.wasted_value)]);
  check(`${label}: chart data table = API timeline (${api.timeline.length} days)`, JSON.stringify(rows) === JSON.stringify(expected));
  const nonZero = api.timeline.reduce((n, d) => n + (d.consumed_count > 0) + (d.wasted_count > 0), 0);
  const bars = await page.locator('[data-testid="activity-chart"] .recharts-bar-rectangle').count();
  check(`${label}: bar chart draws one bar per non-zero value`, bars === nonZero, `bars=${bars} expected=${nonZero}`);
  const ticks = await (await page.locator('[data-testid="activity-chart"] .recharts-cartesian-axis-tick-value').evaluateAll((els) => els.map((e) => e.textContent.trim()))).filter((t) => /[A-Za-z]/.test(t));
  const allTicks = api.timeline.map((d) => tick(d.day, api.period));
  check(`${label}: x-axis labels come from API days`, ticks.length > 0 && ticks.every((tk) => allTicks.includes(tk)), ticks.join(","));
}

try {
  const profile = await register("Alice");
  check("register user A", !!profile.uid);

  // --- Empty state -------------------------------------------------------------------
  const empty = await openImpact("week");
  check("empty: API has no history", empty.summary.consumed_count + empty.summary.wasted_count === 0);
  check("empty state shown", await visible(page.getByText("Your impact starts with your first meal")));

  // --- Seed real history in Firestore (past days) -----------------------------------------
  const seed = spawnSync(E2E.python, ["-I", E2E.seedImpactScript, profile.uid, empty.end], { cwd: BACKEND, encoding: "utf8" });
  check("seed past activity via backend repository", seed.status === 0, (seed.stdout || seed.stderr).trim().split("\n").pop());

  // --- Week view -------------------------------------------------------------------------------
  const week = await openImpact("week");
  check("week: expected backend totals (4 eaten, 1 wasted, $2.49 saved, $1.20 wasted)",
    week.period_totals.consumed_count === 4 && week.period_totals.wasted_count === 1 && week.period_totals.saved_value === 2.49 && week.period_totals.wasted_value === 1.2,
    JSON.stringify(week.period_totals));
  check("week: missing prices / late / undated are not valued by backend",
    week.all_time.unvalued_saved_count === 1 && week.all_time.consumed_late_count === 1 && week.all_time.consumed_undated_count === 1 && week.all_time.unvalued_wasted_count === 1);
  await verify(week, "week");
  check("week: 7 days in range label", (await txt("period-range")).startsWith("Last 7 days"));

  // Tooltip on a real bar shows the API values for that day
  const bar = page.locator('[data-testid="activity-chart"] .recharts-bar-rectangle').first();
  await bar.hover();
  const tip = page.locator('[data-testid="activity-chart"] [role="status"]');
  const tipOk = await visible(tip, 5000);
  const tipText = tipOk ? await tip.innerText() : "";
  const tipDay = week.timeline.find((d) => tipText.includes(new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${d.day}T00:00:00`))));
  check("tooltip shows the hovered day's API values",
    !!tipDay && tipText.includes(`Eaten`) && tipText.includes(`${tipDay.consumed_count} item`) && tipText.includes(`${tipDay.wasted_count} item`), tipText.replace(/\n/g, " | "));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/impact-week-desktop.png`, fullPage: true });

  // --- Switch to month (refetches) -------------------------------------------------------------------
  const monthRes = page.waitForResponse((r) => r.url().includes("/api/dashboard/impact?period=month") && r.status() === 200);
  await page.getByRole("radio", { name: "Last 30 days" }).click();
  const month = await (await monthRes).json();
  check("period switch refetches month and updates URL", new URL(page.url()).searchParams.get("period") === "month" && month.period === "month");
  check("month: expected backend totals (5 eaten, 2 wasted, $10.29 saved)",
    month.period_totals.consumed_count === 5 && month.period_totals.wasted_count === 2 && month.period_totals.saved_value === 10.29, JSON.stringify(month.period_totals));
  await page.waitForFunction(() => document.querySelector('[data-testid="period-range"]')?.textContent?.startsWith("Last 30 days"));
  await verify(month, "month");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/impact-month-desktop.png`, fullPage: true });

  const weekRes = page.waitForResponse((r) => r.url().includes("/api/dashboard/impact?period=week") && r.status() === 200);
  await page.getByRole("radio", { name: "This week" }).click();
  await weekRes;
  check("switching back to week refetches", (await page.waitForFunction(() => document.querySelector('[data-testid="period-range"]')?.textContent?.startsWith("Last 7 days")).then(() => true, () => false)) && (await txt("period-saved")) === usd(2.49));

  // --- Deep link + mobile --------------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 });
  await openImpact("week");
  await visible(tid("period-saved"));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/impact-week-mobile.png`, fullPage: true });
  const overflow = async () => page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll("main *")].filter((el) => el.getBoundingClientRect().right > vw + 1)
      .slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(" ").slice(0, 2).join(".")}`);
    return { scroll: document.documentElement.scrollWidth, vw, offenders };
  });
  for (const [label, url] of [["impact week", "/impact"], ["impact month", "/impact?period=month"], ["dashboard", "/"], ["inventory", "/inventory"]]) {
    await page.goto(`${BASE}${url}`);
    await page.waitForTimeout(1200);
    const o = await overflow();
    check(`mobile 390px: no horizontal overflow (${label})`, o.scroll <= o.vw, `scrollWidth=${o.scroll} viewport=${o.vw} ${o.offenders.join(" ")}`);
  }
  await page.setViewportSize({ width: 1360, height: 900 });

  // --- API error + retry -------------------------------------------------------------------------------------
  await page.route("**/api/dashboard/impact*", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "service_unavailable", message: "Temporarily unavailable." } }) }));
  await page.goto(`${BASE}/impact`);
  check("error state shown (no sign-out)", await visible(page.getByText("We couldn't load your impact")) && new URL(page.url()).pathname === "/impact");
  await page.unroute("**/api/dashboard/impact*");
  await page.getByRole("button", { name: "Try again" }).click();
  check("retry recovers", await visible(tid("period-saved")));

  // --- Dashboard link still consistent ----------------------------------------------------------------------------
  const dash = page.waitForResponse((r) => r.url().includes("/api/dashboard/summary") && r.status() === 200);
  await page.goto(`${BASE}/`);
  const summary = await (await dash).json();
  check("dashboard all-time savings = impact all-time", summary.savings.saved_value === week.all_time.saved_value && (await txt("hero-saved")) === usd(week.all_time.saved_value));

  // --- Isolation ---------------------------------------------------------------------------------------------------------
  await page.goto(`${BASE}/profile`);
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await waitPath(page, "/login");
  await register("Bob");
  const bob = await openImpact("week");
  const bobMonth = await (async () => { const r = page.waitForResponse((x) => x.url().includes("/api/dashboard/impact?period=month") && x.status() === 200); await page.goto(`${BASE}/impact?period=month`); return (await r).json(); })();
  check("user B: no history from user A (week + month)",
    bob.summary.consumed_count === 0 && bob.all_time.saved_value === 0 && bobMonth.period_totals.consumed_count === 0 && await visible(page.getByText("Your impact starts with your first meal")));

  check("no uncaught page errors", pageErrors.length === 0, pageErrors.join(" | "));
} catch (error) {
  check("e2e ran without exceptions", false, String(error?.message ?? error).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
process.exit(failed ? 1 : 0);
