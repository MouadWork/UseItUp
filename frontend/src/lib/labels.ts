/** Human-readable labels and the shared visual language for statuses. */
import type { DateType, DisplayStatus, FoodCategory, FoodUnit, PriorityLevel } from "../types/api";

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  fruits: "Fruits",
  vegetables: "Vegetables",
  dairy: "Dairy",
  meat: "Meat",
  fish: "Fish & seafood",
  eggs: "Eggs",
  bakery: "Bakery",
  grains: "Grains & pasta",
  canned: "Canned",
  frozen: "Frozen",
  snacks: "Snacks",
  beverages: "Beverages",
  condiments: "Condiments & spreads",
  prepared: "Prepared meals",
  other: "Other",
};

export const UNIT_LABELS: Record<FoodUnit, string> = {
  piece: "pieces",
  g: "g",
  kg: "kg",
  ml: "ml",
  l: "L",
  pack: "packs",
};

export const DATE_TYPE_LABELS: Record<DateType, { label: string; hint: string }> = {
  use_by: { label: "Use by", hint: "Safety date: don't eat after it." },
  best_before: { label: "Best before", hint: "Quality date: check before eating." },
};

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  active: "Active",
  expired: "Expired",
  consumed: "Consumed",
  wasted: "Wasted",
};

interface PriorityStyle {
  label: string;
  /** Badge classes */
  badge: string;
  /** Small dot / accent bar */
  dot: string;
  /** Hex for charts */
  hex: string;
}

/** One consistent priority palette, used by badges, cards and charts. */
export const PRIORITY_STYLES: Record<PriorityLevel, PriorityStyle> = {
  expired: { label: "Expired", badge: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500", hex: "#f43f5e" },
  critical: { label: "Critical", badge: "bg-orange-50 text-orange-700 ring-orange-200", dot: "bg-orange-500", hex: "#f97316" },
  high: { label: "High", badge: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-400", hex: "#f59e0b" },
  normal: { label: "This week", badge: "bg-teal-50 text-teal-700 ring-teal-200", dot: "bg-teal-500", hex: "#14b8a6" },
  low: { label: "Low", badge: "bg-brand-50 text-brand-700 ring-brand-200", dot: "bg-brand-500", hex: "#22a861" },
  unknown: { label: "No date", badge: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400", hex: "#94a3b8" },
};
