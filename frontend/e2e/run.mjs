// UseItUp end-to-end test runner.
//
//   npm run e2e                 run every suite
//   npm run e2e -- auth scan    run selected suites
//
// The suites drive a real browser (your installed Chrome/Edge, via playwright-core)
// against the real backend and the Firebase project configured in backend/.env and
// frontend/.env. Each suite creates temporary accounts named e2e-<runId>-*@example.com,
// and the runner deletes them (and their Firestore data) after the suite, pass or fail.
//
// If http://localhost:5173/api/health is not reachable, the runner starts the backend
// (uvicorn on :8000) and the frontend (Vite on :5173) itself and stops them at the end.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(HERE, "..");
const BACKEND = path.resolve(FRONTEND, "..", "backend");
const BASE = process.env.E2E_BASE_URL || "http://localhost:5173";
const ARTIFACTS = path.join(HERE, "artifacts");
const TMP = path.join(HERE, ".tmp");
const SUITES = ["auth", "inventory", "dashboard", "impact", "profile", "name-repair", "scan", "responsive"];

const python = [path.join(BACKEND, ".venv", "Scripts", "python.exe"), path.join(BACKEND, ".venv", "bin", "python")].find(existsSync);
const selected = process.argv.slice(2).length ? process.argv.slice(2) : SUITES;
const unknown = selected.filter((s) => !SUITES.includes(s));
if (unknown.length) {
  console.error(`Unknown suite(s): ${unknown.join(", ")}. Available: ${SUITES.join(", ")}`);
  process.exit(2);
}

// --- Preflight ---------------------------------------------------------------------
const problems = [];
if (!python) problems.push("backend/.venv not found (create it and install backend/requirements-dev.txt).");
if (!existsSync(path.join(BACKEND, ".env"))) problems.push("backend/.env is missing (copy backend/.env.example).");
if (!existsSync(path.join(FRONTEND, ".env"))) problems.push("frontend/.env is missing (copy frontend/.env.example).");
if (problems.length) {
  console.error("E2E preflight failed:\n- " + problems.join("\n- "));
  process.exit(2);
}
mkdirSync(ARTIFACTS, { recursive: true });
mkdirSync(TMP, { recursive: true });

// Barcode video for the fake camera (generated once; git-ignored).
const video = path.join(TMP, "barcode-3017620422003.y4m");
if (!existsSync(video)) {
  const r = spawnSync(python, ["-I", path.join(HERE, "fixtures", "make_barcode_video.py"), "3017620422003", video], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error("Could not generate the barcode video:", r.stderr);
    process.exit(2);
  }
}

// --- Servers ---------------------------------------------------------------------------
async function healthy() {
  try {
    const res = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}
const started = [];
function stopServers() {
  for (const child of started) {
    if (child.exitCode !== null) continue;
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
}
process.on("SIGINT", () => {
  stopServers();
  process.exit(130);
});

if (!(await healthy())) {
  if (BASE !== "http://localhost:5173") {
    console.error(`${BASE} is not reachable; start it first or unset E2E_BASE_URL.`);
    process.exit(2);
  }
  console.log("Starting backend (uvicorn :8000) and frontend (Vite :5173)…");
  started.push(spawn(python, ["-m", "uvicorn", "app.main:app", "--port", "8000"], { cwd: BACKEND, stdio: "ignore" }));
  started.push(spawn(process.execPath, [path.join(FRONTEND, "node_modules", "vite", "bin", "vite.js")], { cwd: FRONTEND, stdio: "ignore" }));
  const deadline = Date.now() + 60_000;
  while (!(await healthy())) {
    if (Date.now() > deadline) {
      console.error("Servers did not become healthy within 60 s.");
      stopServers();
      process.exit(2);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

// --- Run suites ----------------------------------------------------------------------------
const summary = [];
for (const suite of selected) {
  const runId = randomBytes(4).toString("hex");
  const shots = path.join(ARTIFACTS, suite);
  mkdirSync(shots, { recursive: true });
  console.log(`\n=== ${suite} (run ${runId}) ===`);
  const result = spawnSync(process.execPath, [path.join(HERE, "suites", `${suite}.mjs`), runId, shots, BASE], {
    cwd: HERE,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const out = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  process.stdout.write(out);
  const line = out.match(/(\d+)\/(\d+) checks passed\./);
  // Always clean up this run's temporary accounts, even if the suite failed.
  const cleanup = spawnSync(python, ["-I", path.join(BACKEND, "scripts", "e2e_cleanup.py"), runId], { cwd: BACKEND, encoding: "utf8" });
  console.log((cleanup.stdout || cleanup.stderr || "").trim());
  summary.push({
    suite,
    passed: line ? Number(line[1]) : 0,
    total: line ? Number(line[2]) : 0,
    ok: result.status === 0,
    cleaned: cleanup.status === 0,
  });
}
stopServers();

// --- Summary ----------------------------------------------------------------------------------
console.log("\n=== E2E summary ===");
for (const s of summary) {
  console.log(`${s.ok ? "PASS" : "FAIL"}  ${s.suite.padEnd(12)} ${String(s.passed).padStart(3)}/${String(s.total).padEnd(3)} checks   cleanup ${s.cleaned ? "ok" : "FAILED"}`);
}
const failed = summary.filter((s) => !s.ok || !s.cleaned);
console.log(failed.length ? `\n${failed.length} suite(s) failed.` : `\nAll ${summary.length} suites passed. Artifacts: ${ARTIFACTS}`);
process.exit(failed.length ? 1 : 0);
