/**
 * Frontend configuration, read from frontend/.env (VITE_* variables).
 *
 * Only the Firebase *Web App* config lives here. It identifies the project and
 * is not secret. Firebase Admin credentials exist only on the backend.
 */

export interface AppEnv {
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
    storageBucket?: string;
    messagingSenderId?: string;
  };
  /** "" means same origin: requests go to /api/... (proxied by Vite in development). */
  apiBaseUrl: string;
}

const REQUIRED = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_APP_ID",
] as const;

export class ConfigError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(`Missing configuration: ${missing.join(", ")}`);
    this.name = "ConfigError";
    this.missing = missing;
  }
}

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

function optional(value: string | undefined): string | undefined {
  return clean(value) || undefined;
}

let cached: AppEnv | null = null;

/** Returns the validated config, or throws ConfigError listing what is missing. */
export function getEnv(): AppEnv {
  if (cached) return cached;
  const raw = import.meta.env;
  const missing = REQUIRED.filter((key) => !clean(raw[key]));
  if (missing.length > 0) throw new ConfigError([...missing]);

  cached = {
    firebase: {
      apiKey: clean(raw.VITE_FIREBASE_API_KEY),
      authDomain: clean(raw.VITE_FIREBASE_AUTH_DOMAIN),
      projectId: clean(raw.VITE_FIREBASE_PROJECT_ID),
      appId: clean(raw.VITE_FIREBASE_APP_ID),
      storageBucket: optional(raw.VITE_FIREBASE_STORAGE_BUCKET),
      messagingSenderId: optional(raw.VITE_FIREBASE_MESSAGING_SENDER_ID),
    },
    apiBaseUrl: clean(raw.VITE_API_BASE_URL).replace(/\/+$/, ""),
  };
  return cached;
}
