/**
 * Form values <-> API payloads for food items.
 *
 * Client-side checks mirror the backend's limits only to give instant
 * feedback. The FastAPI backend remains the authority: its 422 responses are
 * shown next to the matching fields.
 */
import type { DateType, Food, FoodCategory, FoodInput, FoodUnit, FoodUpdate } from "../../types/api";

export interface FoodFormValues {
  name: string;
  category: FoodCategory;
  quantity: string;
  unit: FoodUnit;
  purchase_date: string;
  expiration_date: string;
  date_type: DateType;
  price: string;
  barcode: string;
  /** Product photo URL (from Open Food Facts); "" when none. */
  image_url: string;
}

export type FoodFormErrors = Partial<Record<keyof FoodFormValues, string>>;

// Same limits as backend/app/schemas/food.py
export const LIMITS = { nameMax: 120, quantityMax: 100_000, priceMax: 1_000_000 } as const;
const PRICE_PATTERN = /^\d+(\.\d{1,3})?$/;
const BARCODE_PATTERN = /^\d{6,14}$/;

export function emptyFoodValues(purchaseDate: string): FoodFormValues {
  return {
    name: "",
    category: "other",
    quantity: "1",
    unit: "piece",
    purchase_date: purchaseDate,
    expiration_date: "",
    date_type: "use_by",
    price: "",
    barcode: "",
    image_url: "",
  };
}

export function foodToValues(food: Food): FoodFormValues {
  return {
    name: food.name,
    category: food.category,
    quantity: String(food.quantity),
    unit: food.unit,
    purchase_date: food.purchase_date ?? "",
    expiration_date: food.expiration_date ?? "",
    date_type: food.date_type,
    price: food.price === null ? "" : String(food.price),
    barcode: food.barcode ?? "",
    image_url: food.image_url ?? "",
  };
}

export function validateFoodValues(v: FoodFormValues): FoodFormErrors {
  const errors: FoodFormErrors = {};
  const name = v.name.trim();
  if (!name) errors.name = "Please enter a product name.";
  else if (name.length > LIMITS.nameMax) errors.name = `Use at most ${LIMITS.nameMax} characters.`;

  const quantity = Number(v.quantity.replace(",", "."));
  if (!v.quantity.trim() || !Number.isFinite(quantity) || quantity <= 0) errors.quantity = "Enter a quantity greater than 0.";
  else if (quantity > LIMITS.quantityMax) errors.quantity = `Quantity can't be more than ${LIMITS.quantityMax.toLocaleString("en")}.`;

  const price = v.price.trim().replace(",", ".");
  if (price) {
    if (!PRICE_PATTERN.test(price)) errors.price = "Enter a price like 3.49 (up to 3 decimals).";
    else if (Number(price) > LIMITS.priceMax) errors.price = "That price looks too high.";
  }

  const barcode = v.barcode.trim();
  if (barcode && !BARCODE_PATTERN.test(barcode)) errors.barcode = "A barcode has 6 to 14 digits.";

  // ISO dates compare correctly as strings.
  if (v.purchase_date && v.expiration_date && v.expiration_date < v.purchase_date) {
    errors.expiration_date = "The expiration date can't be before the purchase date.";
  }
  return errors;
}

function normalized(v: FoodFormValues) {
  const price = v.price.trim().replace(",", ".");
  return {
    name: v.name.trim(),
    category: v.category,
    quantity: Number(v.quantity.replace(",", ".")),
    unit: v.unit,
    purchase_date: v.purchase_date || null,
    expiration_date: v.expiration_date || null,
    date_type: v.date_type,
    // Sent as a string so the backend's Decimal keeps exact cents.
    price: price ? price : null,
    barcode: v.barcode.trim() || null,
    image_url: v.image_url.trim() || null,
  };
}

export function toCreatePayload(v: FoodFormValues): FoodInput {
  return normalized(v);
}

/** Only the fields that changed (cleared optional fields become null). */
export function toUpdatePayload(initial: FoodFormValues, v: FoodFormValues): FoodUpdate {
  const before = normalized(initial);
  const after = normalized(v);
  const changes: Record<string, unknown> = {};
  for (const key of Object.keys(after) as Array<keyof typeof after>) {
    const a = before[key];
    const b = after[key];
    const same = key === "price" && a !== null && b !== null ? Number(a) === Number(b) : a === b;
    if (!same) changes[key] = b;
  }
  return changes as FoodUpdate;
}

export function sameValues(a: FoodFormValues, b: FoodFormValues): boolean {
  return (Object.keys(a) as Array<keyof FoodFormValues>).every((k) => a[k] === b[k]);
}
