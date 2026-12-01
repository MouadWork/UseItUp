/**
 * The single HTTP client for the UseItUp FastAPI backend.
 *
 * - Attaches the Firebase ID token as "Authorization: Bearer <token>".
 * - Converts the backend's {"error": {...}} format into a typed ApiError.
 *
 * Session rules (deliberately conservative):
 * - A 401 from the API is retried ONCE with a force-refreshed token, because
 *   an ID token can expire between being read and being checked.
 * - The user is signed out only when the session is genuinely invalid:
 *     * the API still answers 401 "unauthorized" to a freshly refreshed token, or
 *     * Firebase itself reports the token/user as expired, revoked or disabled.
 * - Network failures, timeouts, 5xx errors and "server not configured" errors
 *   NEVER sign the user out; they surface as retryable errors instead.
 */
import { signOut } from "@firebase/auth";

import { getEnv } from "../config/env";
import type { ApiErrorBody, ApiFieldError } from "../types/api";
import { getFirebaseAuth } from "./firebase";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiFieldError[];

  constructor(status: number, code: string, message: string, details: ApiFieldError[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** The request never got a usable answer (offline, server down, timeout). */
  get isNetworkError(): boolean {
    return this.status === 0 || this.code === "server_unavailable";
  }

  /** Worth offering a "Try again" button. */
  get isRetryable(): boolean {
    return this.isNetworkError || this.status >= 500;
  }

  /** Field-level validation messages, keyed by field name. */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const d of this.details) {
      if (d.field && !(d.field in result)) result[d.field] = d.message;
    }
    return result;
  }
}

// --- Session-expired signal (the auth layer listens to show a message) -------------

type Listener = () => void;
const sessionExpiredListeners = new Set<Listener>();

export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

async function endInvalidSession(): Promise<void> {
  sessionExpiredListeners.forEach((listener) => listener());
  try {
    await signOut(getFirebaseAuth());
  } catch {
    // Signing out locally cannot meaningfully fail; ignore.
  }
}

// Firebase error codes that mean the session itself is no longer valid.
const INVALID_SESSION_CODES = new Set([
  "auth/user-token-expired",
  "auth/user-disabled",
  "auth/user-not-found",
  "auth/invalid-user-token",
]);

function firebaseErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

async function getIdToken(forceRefresh: boolean): Promise<string> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new ApiError(401, "not_signed_in", "Please sign in to continue.");
  try {
    return await user.getIdToken(forceRefresh);
  } catch (error) {
    if (INVALID_SESSION_CODES.has(firebaseErrorCode(error) ?? "")) {
      await endInvalidSession();
      throw new ApiError(401, "session_expired", "Your session has expired. Please sign in again.");
    }
    // e.g. auth/network-request-failed: keep the user signed in.
    throw new ApiError(0, "network_error", "Couldn't refresh your session. Check your connection and try again.");
  }
}

// --- Requests ----------------------------------------------------------------------

type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
  /** Send the Firebase ID token (default true). */
  auth?: boolean;
}

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return `${getEnv().apiBaseUrl}${path}${qs ? `?${qs}` : ""}`;
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === "object" && value !== null && "error" in value &&
    typeof (value as ApiErrorBody).error?.message === "string"
  );
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: e.g. the dev proxy could not reach the backend.
  }
  if (isErrorBody(body)) {
    const { code, message, details } = body.error;
    return new ApiError(response.status, code, message, details ?? []);
  }
  if (response.status >= 500 || response.status === 0) {
    return new ApiError(response.status, "server_unavailable", "The UseItUp server isn't responding. Please try again in a moment.");
  }
  return new ApiError(response.status, "http_error", `Request failed (${response.status}).`);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, signal, auth = true } = options;
  const url = buildUrl(path, query);

  const send = async (forceRefresh: boolean): Promise<Response> => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth) headers.Authorization = `Bearer ${await getIdToken(forceRefresh)}`;
    try {
      return await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, "network_error", "Can't reach the UseItUp server. Check your connection and try again.");
    }
  };

  let response = await send(false);

  if (response.status === 401 && auth) {
    // The token may simply have expired since it was read: retry once with a fresh one.
    response = await send(true);
    if (response.status === 401) {
      const error = await toApiError(response);
      if (error.code === "unauthorized") await endInvalidSession();
      throw error;
    }
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, "invalid_response", "The server sent an unexpected response.");
  }
}
