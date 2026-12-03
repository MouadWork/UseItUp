import { CalendarDays, ImageOff, Info, Package, ReceiptText, Save } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { ApiError } from "../../lib/api";
import { cn } from "../../lib/cn";
import { CATEGORY_LABELS, DATE_TYPE_LABELS, UNIT_LABELS } from "../../lib/labels";
import { FOOD_CATEGORIES, FOOD_UNITS, type Currency, type DateType, type FoodCategory, type ProductLookup } from "../../types/api";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { FieldShell, InputField, SelectField } from "../ui/Field";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Alert } from "../ui/States";
import { BarcodeLookup } from "./BarcodeLookup";
import { CATEGORY_VISUALS } from "./CategoryIcon";
import { LIMITS, sameValues, validateFoodValues, type FoodFormErrors, type FoodFormValues } from "./foodFormModel";

export type SubmitIntent = "save" | "save-another";

interface FoodFormProps {
  initialValues: FoodFormValues;
  currency: Currency;
  submitLabel: string;
  /** Show a second "Save & add another" button (Add page). */
  allowAddAnother?: boolean;
  autoFocusName?: boolean;
  /** Throw an ApiError to show backend validation messages. */
  onSubmit: (values: FoodFormValues, intent: SubmitIntent) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  secondaryAction?: ReactNode;
  /** Show barcode scan / Open Food Facts lookup (Add page). */
  barcodeLookup?: boolean;
}

const FIELD_KEYS = new Set<keyof FoodFormValues>([
  "name", "category", "quantity", "unit", "purchase_date", "expiration_date", "date_type", "price", "barcode", "image_url",
]);

function FormSection({ icon, title, description, children }: { icon: ReactNode; title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">{icon}</span>
        <div>
          <h2 className="font-bold tracking-tight">{title}</h2>
          {description && <p className="text-sm text-muted">{description}</p>}
        </div>
      </div>
      <div className="space-y-5">{children}</div>
    </Card>
  );
}

export function FoodForm({
  initialValues,
  currency,
  submitLabel,
  allowAddAnother,
  autoFocusName,
  onSubmit,
  onDirtyChange,
  secondaryAction,
  barcodeLookup,
}: FoodFormProps) {
  const [values, setValues] = useState<FoodFormValues>(initialValues);
  const [errors, setErrors] = useState<FoodFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<SubmitIntent | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  // Fields the user changed by hand: a barcode lookup never overwrites these.
  const touched = useRef(new Set<keyof FoodFormValues>());
  const dirty = !sameValues(initialValues, values);

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  function set<K extends keyof FoodFormValues>(key: K, value: FoodFormValues[K]) {
    touched.current.add(key);
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  /** Prefill from Open Food Facts without overwriting anything the user entered. */
  function applyProduct(product: ProductLookup): string[] {
    const current = valuesRef.current;
    const patch: Partial<FoodFormValues> = {};
    const filled: string[] = [];
    if (product.name && !touched.current.has("name") && !current.name.trim()) {
      patch.name = product.name;
      filled.push("name");
    }
    if (product.category && !touched.current.has("category") && current.category === "other") {
      patch.category = product.category;
      filled.push("category");
    }
    if (product.image_url && !touched.current.has("image_url") && !current.image_url) {
      patch.image_url = product.image_url;
      filled.push("photo");
    }
    if (Object.keys(patch).length > 0) {
      setValues((v) => ({ ...v, ...patch }));
      setErrors((e) => ({ ...e, name: patch.name ? undefined : e.name }));
    }
    return filled;
  }

  function focusFirstError(found: FoodFormErrors) {
    const first = Object.keys(found)[0];
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function handleSubmit(event: FormEvent, intent: SubmitIntent = "save") {
    event.preventDefault();
    const found = validateFoodValues(values);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }
    setSubmitting(intent);
    try {
      await onSubmit(values, intent);
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldErrors: FoodFormErrors = {};
        for (const [field, message] of Object.entries(error.fieldErrors())) {
          if (FIELD_KEYS.has(field as keyof FoodFormValues)) fieldErrors[field as keyof FoodFormValues] = message;
        }
        setErrors(fieldErrors);
        const general = error.details.find((d) => !d.field || !FIELD_KEYS.has(d.field as keyof FoodFormValues));
        setFormError(Object.keys(fieldErrors).length > 0 && !general ? null : general?.message ?? error.message);
        focusFirstError(fieldErrors);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(null);
    }
  }

  const dateHint = DATE_TYPE_LABELS[values.date_type].hint;

  return (
    <form ref={formRef} onSubmit={(e) => handleSubmit(e)} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}

      <FormSection icon={<Package className="size-4" aria-hidden />} title="Product" description="What is it, and how much do you have?">
        {barcodeLookup && (
          <BarcodeLookup
            barcode={values.barcode}
            error={errors.barcode}
            onBarcodeChange={(v) => set("barcode", v)}
            onProduct={applyProduct}
          />
        )}
        <InputField
          label="Product name"
          name="name"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. Greek yogurt"
          maxLength={LIMITS.nameMax}
          autoFocus={autoFocusName}
          autoComplete="off"
          error={errors.name}
          required
        />

        {values.image_url && (
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 ring-1 ring-inset ring-line" data-testid="product-photo">
            <img
              src={values.image_url}
              alt=""
              referrerPolicy="no-referrer"
              className="size-12 shrink-0 rounded-lg bg-white object-contain ring-1 ring-line"
            />
            <p className="flex-1 text-sm text-ink-soft">Product photo from Open Food Facts</p>
            <Button size="sm" variant="ghost" icon={ImageOff} onClick={() => set("image_url", "")}>
              Remove
            </Button>
          </div>
        )}

        <FieldShell label="Category" error={errors.category}>
          {() => (
            <div role="radiogroup" aria-label="Category" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {FOOD_CATEGORIES.map((category: FoodCategory) => {
                const { icon: Icon, tile } = CATEGORY_VISUALS[category];
                const active = values.category === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => set("category", category)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl px-1.5 py-2.5 text-center text-[0.6875rem] font-semibold leading-tight ring-1 transition",
                      active ? "bg-brand-50 text-brand-900 ring-2 ring-brand-500" : "bg-white text-ink-soft ring-line hover:ring-brand-200",
                    )}
                  >
                    <span className={cn("grid size-8 place-items-center rounded-lg ring-1 ring-inset", tile)}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    {CATEGORY_LABELS[category]}
                  </button>
                );
              })}
            </div>
          )}
        </FieldShell>

        <div className="grid grid-cols-[1fr_8.5rem] gap-3">
          <InputField
            label="Quantity"
            name="quantity"
            inputMode="decimal"
            value={values.quantity}
            onChange={(e) => set("quantity", e.target.value)}
            error={errors.quantity}
            required
          />
          <SelectField
            label="Unit"
            name="unit"
            value={values.unit}
            onChange={(e) => set("unit", e.target.value as FoodFormValues["unit"])}
            options={FOOD_UNITS.map((u) => ({ value: u, label: UNIT_LABELS[u] }))}
          />
        </div>
      </FormSection>

      <FormSection icon={<CalendarDays className="size-4" aria-hidden />} title="Dates" description="UseItUp ranks your food using the date on the pack.">
        <FieldShell label="Type of date" hint={dateHint}>
          {() => (
            <SegmentedControl<DateType>
              label="Type of date"
              value={values.date_type}
              onChange={(v) => set("date_type", v)}
              options={[
                { value: "use_by", label: DATE_TYPE_LABELS.use_by.label },
                { value: "best_before", label: DATE_TYPE_LABELS.best_before.label },
              ]}
            />
          )}
        </FieldShell>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label={`${DATE_TYPE_LABELS[values.date_type].label} date`}
            name="expiration_date"
            type="date"
            value={values.expiration_date}
            onChange={(e) => set("expiration_date", e.target.value)}
            hint="Leave empty if there's no date. It will show as “No date”."
            error={errors.expiration_date}
          />
          <InputField
            label="Purchase date"
            name="purchase_date"
            type="date"
            value={values.purchase_date}
            onChange={(e) => set("purchase_date", e.target.value)}
            error={errors.purchase_date}
          />
        </div>
      </FormSection>

      <FormSection
        icon={<ReceiptText className="size-4" aria-hidden />}
        title={barcodeLookup ? "Price" : "Price & barcode"}
        description="Optional details."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label={`Price (${currency.code})`}
            name="price"
            inputMode="decimal"
            leading={<span className="text-sm font-semibold">{currency.symbol}</span>}
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            placeholder="0.00"
            hint="Used only to estimate the money you save."
            error={errors.price}
          />
          {!barcodeLookup && (
            <InputField
              label="Barcode"
              name="barcode"
              inputMode="numeric"
              value={values.barcode}
              onChange={(e) => set("barcode", e.target.value)}
              placeholder="e.g. 3017620422003"
              error={errors.barcode}
            />
          )}
        </div>
        <p className="flex items-start gap-2 text-xs text-muted">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          Without a price, the item still counts as saved when you eat it in time. It just has no money value.
        </p>
      </FormSection>

      {/* Floating action bar on phones (above the bottom navigation); a plain row on desktop. */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 rounded-2xl bg-white/95 p-2 shadow-lift ring-1 ring-line backdrop-blur lg:static lg:justify-end lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0 lg:backdrop-blur-none">
        {secondaryAction}
        {allowAddAnother && (
          <Button
            variant="secondary"
            size="lg"
            loading={submitting === "save-another"}
            disabled={submitting !== null}
            onClick={(e) => handleSubmit(e, "save-another")}
            aria-label="Save & add another"
          >
            <span className="sm:hidden">+ Another</span>
            <span className="hidden sm:inline">Save & add another</span>
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          icon={Save}
          loading={submitting === "save"}
          disabled={submitting !== null}
          className="flex-1 lg:flex-none"
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
