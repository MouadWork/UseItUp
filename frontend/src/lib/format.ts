/**
 * Display formatting only. No business logic: amounts, priorities and
 * days remaining all come from the Python backend.
 */
import type { Currency, IsoDate, IsoDateTime } from "../types/api";

const LOCALE = "en";

/** Format a money amount in the user's profile currency (no conversion). */
export function formatMoney(amount: number, currency: Pick<Currency, "code" | "symbol" | "decimals">): string {
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: currency.code,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: currency.decimals,
      maximumFractionDigits: currency.decimals,
    }).format(amount);
  } catch {
    return `${currency.symbol} ${amount.toFixed(currency.decimals)}`;
  }
}

/**
 * Parse "YYYY-MM-DD" as a calendar date. (new Date("2026-03-10") would be
 * read as UTC midnight and can show the previous day in some time zones.)
 */
function calendarDate(iso: IsoDate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function formatDate(iso: IsoDate | null | undefined, withYear = false): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(calendarDate(iso));
}

/** "Thursday, 3 December" for a calendar date such as the backend's `today`. */
export function formatLongDate(iso: IsoDate): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long" }).format(calendarDate(iso));
}

export function formatDateTime(iso: IsoDateTime | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** "just now", "5 min ago", "3 days ago": for timestamps such as created_at. */
export function formatRelative(iso: IsoDateTime, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), "day");
  return formatDateTime(iso);
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return "—";
  return new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 0 }).format(ratio);
}

export function formatQuantity(quantity: number, unit: string): string {
  const q = Number.isInteger(quantity) ? String(quantity) : quantity.toLocaleString(LOCALE, { maximumFractionDigits: 2 });
  if (unit === "piece") return `${q} ${quantity === 1 ? "piece" : "pieces"}`;
  if (unit === "pack") return `${q} ${quantity === 1 ? "pack" : "packs"}`;
  return `${q} ${unit}`;
}

export function initials(name: string | null | undefined, email?: string | null): string {
  const source = (name || email || "?").trim();
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}
