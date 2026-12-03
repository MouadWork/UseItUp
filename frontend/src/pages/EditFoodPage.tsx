import { ArrowLeft, CircleCheck, PackageX, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { useAuth } from "../auth/AuthProvider";
import { CategoryIcon } from "../components/food/CategoryIcon";
import { CautionNote, Countdown, ExpiryLabel, PriorityBadge } from "../components/food/FoodBits";
import { FoodForm } from "../components/food/FoodForm";
import { foodToValues, toUpdatePayload, type FoodFormValues } from "../components/food/foodFormModel";
import { Button, ButtonLink } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/States";
import { useToast } from "../components/ui/Toast";
import { useApi } from "../hooks/useApi";
import { useFoodActions, type FoodAction } from "../hooks/useFoodActions";
import { useUnsavedChangesPrompt } from "../hooks/useUnsavedChangesPrompt";
import { formatDateTime, formatMoney, formatQuantity } from "../lib/format";
import { CATEGORY_LABELS } from "../lib/labels";
import { api } from "../lib/endpoints";
import { useNotifications } from "../notifications/NotificationsProvider";
import type { Currency, Food } from "../types/api";

function StatusPanel({ food, currency, onAction }: { food: Food; currency: Currency; onAction: (a: FoodAction, f: Food) => void }) {
  const finished = food.status === "consumed" || food.status === "wasted";
  const expired = food.status === "expired";
  const finishedAt = food.consumed_at ?? food.wasted_at;

  return (
    <Card className="p-5 sm:p-6 lg:sticky lg:top-10">
      <div className="flex items-start gap-4">
        <CategoryIcon category={food.category} imageUrl={food.image_url} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">{food.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {formatQuantity(food.quantity, food.unit)} · {CATEGORY_LABELS[food.category]}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <PriorityBadge food={food} />
        <Countdown food={food} className="text-sm" />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
        <div>
          <dt className="text-xs text-muted">Date</dt>
          <dd className="font-semibold"><ExpiryLabel food={food} withYear /></dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Price</dt>
          <dd className="font-semibold tabular-nums">{food.price === null ? "—" : formatMoney(food.price, currency)}</dd>
        </div>
      </dl>

      <p className="mt-4 text-sm leading-relaxed text-ink-soft">
        {finished && finishedAt
          ? `${food.status === "consumed" ? "Eaten" : "Marked as wasted"} on ${formatDateTime(finishedAt)}.`
          : food.reason}
      </p>
      {!finished && <CautionNote food={food} className="mt-3" />}

      <div className="mt-6 flex flex-col gap-2">
        {!finished &&
          (expired ? (
            <>
              <Button variant="danger-soft" icon={Trash2} fullWidth onClick={() => onAction("waste", food)}>
                Discard (mark as wasted)
              </Button>
              <Button variant="ghost" fullWidth onClick={() => onAction("consume", food)}>
                I already ate it
              </Button>
            </>
          ) : (
            <>
              <Button icon={CircleCheck} fullWidth onClick={() => onAction("consume", food)}>
                Mark as eaten
              </Button>
              <Button variant="secondary" fullWidth onClick={() => onAction("waste", food)}>
                Mark as wasted
              </Button>
            </>
          ))}
        <Button variant="ghost" size="sm" icon={Trash2} className="mt-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => onAction("delete", food)}>
          Delete item
        </Button>
      </div>
    </Card>
  );
}

export function EditFoodPage() {
  const { foodId = "" } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const notifications = useNotifications();
  const food = useApi((signal) => api.getFood(foodId, { signal }), [foodId]);
  const [dirty, setDirty] = useState(false);
  const prompt = useUnsavedChangesPrompt(dirty);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);

  const actions = useFoodActions({
    onDone: (action, _food, updated) => {
      if (action === "delete") {
        prompt.allowNextNavigation();
        navigate("/inventory", { replace: true });
      } else if (updated) {
        food.setData(updated);
        setDirty(false);
      }
    },
  });

  if (!profile) return null;

  const back = (
    <Link to="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
      <ArrowLeft className="size-4" aria-hidden /> Inventory
    </Link>
  );

  if (food.loading && !food.data) {
    return (
      <>
        {back}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" aria-busy="true">
          <Skeleton className="h-[32rem] rounded-2xl" />
          <Skeleton className="order-first h-72 rounded-2xl lg:order-none" />
        </div>
      </>
    );
  }

  if (food.error && !food.data) {
    return (
      <>
        {back}
        <Card className="mx-auto max-w-lg">
          {food.error.status === 404 ? (
            <EmptyState
              icon={<PackageX className="size-6" aria-hidden />}
              title="Item not found"
              description="It may have been deleted, or the link is wrong."
              action={<ButtonLink to="/inventory" variant="secondary" icon={ArrowLeft}>Back to inventory</ButtonLink>}
            />
          ) : (
            <ErrorState error={food.error} onRetry={food.reload} />
          )}
        </Card>
      </>
    );
  }

  if (!food.data) return null;
  const current = food.data;

  async function handleSubmit(values: FoodFormValues) {
    const patch = toUpdatePayload(foodToValues(current), values);
    if (Object.keys(patch).length === 0) {
      toast.success("No changes to save.");
      return;
    }
    const updated = await api.updateFood(current.id, patch);
    food.setData(updated);
    setDirty(false);
    if ("expiration_date" in patch) notifications.refresh(); // a new date can change reminders
    toast.success("Changes saved.");
  }

  return (
    <>
      {back}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="lg:order-2">
          <StatusPanel food={current} currency={profile.currency} onAction={actions.request} />
        </div>
        <div className="min-w-0">
          <h2 className="mb-4 text-lg font-extrabold tracking-tight">Edit details</h2>
          <FoodForm
            key={current.updated_at}
            initialValues={foodToValues(current)}
            currency={profile.currency}
            submitLabel="Save changes"
            onSubmit={handleSubmit}
            onDirtyChange={onDirtyChange}
          />
        </div>
      </div>
      {actions.dialog}
      {prompt.dialog}
    </>
  );
}
