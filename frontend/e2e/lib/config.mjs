// Shared configuration for the UseItUp end-to-end suites.
// Every suite is a standalone script: node suites/<name>.mjs <runId> <artifactsDir> [baseUrl]
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const E2E_DIR = path.resolve(HERE, "..");
export const FRONTEND_DIR = path.resolve(E2E_DIR, "..");
export const REPO_DIR = path.resolve(FRONTEND_DIR, "..");
export const BACKEND_DIR = path.join(REPO_DIR, "backend");
export const TMP_DIR = path.join(E2E_DIR, ".tmp");

/** Python from the backend virtual environment (Windows or macOS/Linux layout). */
export function backendPython() {
  const candidates = [
    path.join(BACKEND_DIR, ".venv", "Scripts", "python.exe"),
    path.join(BACKEND_DIR, ".venv", "bin", "python"),
  ];
  return candidates.find((p) => existsSync(p)) ?? candidates[0];
}

/** An installed Chrome / Edge / Chromium (no browser download needed). Override with CHROME_PATH. */
export function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    `${process.env.LOCALAPPDATA ?? ""}/Google/Chrome/Application/chrome.exe`,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  return candidates.find((p) => p && existsSync(p)) ?? null;
}

export const E2E = {
  runId: process.argv[2],
  shots: process.argv[3] || "",
  base: process.argv[4] || process.env.E2E_BASE_URL || "http://localhost:5173",
  chrome: findChrome(),
  python: backendPython(),
  backendDir: BACKEND_DIR,
  seedImpactScript: path.join(BACKEND_DIR, "scripts", "e2e_seed_impact.py"),
  barcodeVideo: path.join(TMP_DIR, "barcode-3017620422003.y4m"),
};

if (!E2E.runId || !/^[0-9a-f]{8}$/.test(E2E.runId)) {
  throw new Error("Run suites through `npm run e2e` (or pass an 8-character hex run id as the first argument).");
}
if (!E2E.chrome) {
  throw new Error("No Chrome/Edge/Chromium found. Set CHROME_PATH to your browser executable.");
}
