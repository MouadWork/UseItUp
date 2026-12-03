/**
 * TypeScript mirrors of the FastAPI response/request schemas
 * (backend/app/schemas). Values such as priority, days_remaining, reason,
 * caution and all money amounts are computed by Python; the frontend only
 * displays them.
 */

// --- Enums -------------------------------------------------------------------

export const FOOD_CATEGORIES = [
  "fruits", "vegetables", "dairy", "meat", "fish", "eggs", "bakery", "grains",
  "canned", "frozen", "snacks", "beverages", "condiments", "prepared", "other",
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export const FOOD_UNITS = ["piece", "g", "kg", "ml", "l", "pack"] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

export type DateType = "use_by" | "best_before";

export const DISPLAY_STATUSES = ["active", "expired", "consumed", "wasted"] as const;
export type DisplayStatus = (typeof DISPLAY_STATUSES)[number];

export const PRIORITY_LEVELS = ["expired", "critical", "high", "normal", "low", "unknown"] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];
export type NotificationKind = "today" | "tomorrow" | "soon";
export type ImpactPeriod = "week" | "month";

/** ISO calendar date, e.g. "2026-03-10" (no time, no time zone). */
export type IsoDate = string;
/** ISO timestamp with time zone, e.g. "2026-03-10T12:00:00Z". */
export type IsoDateTime = string;

// --- Errors ----------------------------------------------------------------------

export interface ApiFieldError {
  field: string | null;
  message: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: ApiFieldError[] };
}

// --- Users -----------------------------------------------------------------------

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

export interface Profile {
  uid: string;
  email: string | null;
  display_name: string | null;
  timezone: string;
  currency: Currency;
  currency_note: string;
  created_at: IsoDateTime;
}

export interface ProfileUpdate {
  display_name?: string;
  timezone?: string;
  currency?: string;
}

// --- Foods -----------------------------------------------------------------------

export interface Food {
  id: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: FoodUnit;
  purchase_date: IsoDate | null;
  expiration_date: IsoDate | null;
  date_type: DateType;
  price: number | null;
  barcode: string | null;
  image_url: string | null;
  status: DisplayStatus;
  days_remaining: number | null;
  priority: PriorityLevel | null;
  reason: string;
  caution: string | null;
  consumed_at: IsoDateTime | null;
  wasted_at: IsoDateTime | null;
  created_at: IsoDateTime;
  updated_at: IsoDateTime;
}

export interface FoodList {
  items: Food[];
  total: number;
}

export interface FoodInput {
  name: string;
  category?: FoodCategory;
  quantity?: number;
  unit?: FoodUnit;
  purchase_date?: IsoDate | null;
  expiration_date?: IsoDate | null;
  date_type?: DateType;
  price?: string | number | null;
  barcode?: string | null;
  image_url?: string | null;
}

export type FoodUpdate = Partial<FoodInput>;

export interface FoodFilters {
  q?: string;
  category?: FoodCategory;
  status?: DisplayStatus;
  priority?: PriorityLevel;
}

// --- Dashboard ----------------------------------------------------------------------

export interface InventorySummary {
  active_count: number;
  expired_count: number;
  approaching_count: number;
  unknown_date_count: number;
  consumed_count: number;
  wasted_count: number;
  waste_rate: number | null;
}

export interface Savings {
  currency: string;
  saved_value: number;
  saved_count: number;
  unvalued_saved_count: number;
  consumed_late_count: number;
  consumed_undated_count: number;
  wasted_value: number;
  wasted_count: number;
  unvalued_wasted_count: number;
  is_estimate: boolean;
  note: string;
}

export interface DashboardSummary {
  display_name: string | null;
  today: IsoDate;
  timezone: string;
  summary: InventorySummary;
  eat_first: Food[];
  needs_decision: Food[];
  coming_up: Food[];
  recently_added: Food[];
  savings: Savings;
  unread_notifications: number;
}

export interface DailyImpact {
  day: IsoDate;
  consumed_count: number;
  wasted_count: number;
  saved_value: number;
  wasted_value: number;
}

export interface PeriodTotals {
  consumed_count: number;
  wasted_count: number;
  saved_value: number;
  wasted_value: number;
}

export interface Impact {
  period: ImpactPeriod;
  start: IsoDate;
  end: IsoDate;
  currency: string;
  timeline: DailyImpact[];
  period_totals: PeriodTotals;
  all_time: Savings;
  summary: InventorySummary;
}

// --- Notifications -------------------------------------------------------------------

export interface AppNotification {
  id: string;
  food_id: string;
  kind: NotificationKind;
  message: string;
  expiration_date: IsoDate;
  read: boolean;
  created_at: IsoDateTime;
  read_at: IsoDateTime | null;
}

export interface NotificationList {
  items: AppNotification[];
  unread_count: number;
}

// --- Products (barcode lookup) ----------------------------------------------------------

export interface ProductLookup {
  barcode: string;
  name: string | null;
  brand: string | null;
  category: FoodCategory | null;
  image_url: string | null;
  quantity_text: string | null;
  source: string;
}
