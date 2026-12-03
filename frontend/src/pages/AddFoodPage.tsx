import { ArrowLeft, ListOrdered, ShieldCheck } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";

import { useAuth } from "../auth/AuthProvider";
import { FoodForm, type SubmitIntent } from "../components/food/FoodForm";
import { emptyFoodValues, toCreatePayload, type FoodFormValues } from "../components/food/foodFormModel";
import { PageHeader } from "../components/layout/PageHeader";
import { Card } from "../components/ui/Card";
import { useToast } from "../components/ui/Toast";
import { useUnsavedChangesPrompt } from "../hooks/useUnsavedChangesPrompt";
import { api } from "../lib/endpoints";
import { useNotifications } from "../notifications/NotificationsProvider";
import { todayInZone } from "../lib/timezone";

export function AddFoodPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const notifications = useNotifications();
  const [formKey, setFormKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const prompt = useUnsavedChangesPrompt(dirty);
  const timezone = profile?.timezone ?? "UTC";

  // Default purchase date = today in the user's profile time zone (form default only).
  const initialValues = useMemo(() => emptyFoodValues(todayInZone(timezone)), [timezone, formKey]);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);

  if (!profile) return null;

  async function handleSubmit(values: FoodFormValues, intent: SubmitIntent) {
    const food = await api.createFood(toCreatePayload(values));
    notifications.refresh(); // a soon-expiring item creates a reminder
    if (intent === "save-another") {
      toast.success(`Added “${food.name}”. Ready for the next one.`);
      setDirty(false);
      setFormKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      toast.success(`Added “${food.name}” to your inventory.`);
      prompt.allowNextNavigation();
      navigate("/inventory", { state: { highlight: food.id } });
    }
  }

  return (
    <>
      <Link to="/inventory" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Inventory
      </Link>
      <PageHeader title="Add food" description="Add what you bought. Only the name is required." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <FoodForm
          key={formKey}
          initialValues={initialValues}
          currency={profile.currency}
          submitLabel="Save item"
          allowAddAnother
          autoFocusName
          barcodeLookup
          onSubmit={handleSubmit}
          onDirtyChange={onDirtyChange}
        />

        <aside className="hidden space-y-4 lg:block">
          <Card className="sticky top-10 space-y-5 p-5">
            <div className="flex gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              <div className="text-sm">
                <p className="font-semibold">Use by vs. best before</p>
                <p className="mt-1 text-muted">
                  <strong className="font-semibold text-ink-soft">Use by</strong> is about safety: don't eat it after that date.{" "}
                  <strong className="font-semibold text-ink-soft">Best before</strong> is about quality.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <ListOrdered className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              <div className="text-sm">
                <p className="font-semibold">Eat First</p>
                <p className="mt-1 text-muted">Items closest to their date appear at the top of your inventory, with the reason why.</p>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {prompt.dialog}
    </>
  );
}
