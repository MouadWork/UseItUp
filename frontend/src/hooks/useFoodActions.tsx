/**
 * Consume / waste / delete with confirmation dialogs. All three are final in
 * the backend, so every action asks first. Results come from the API.
 */
import { useState, type ReactNode } from "react";

import { CautionNote } from "../components/food/FoodBits";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { useToast } from "../components/ui/Toast";
import { ApiError } from "../lib/api";
import { api } from "../lib/endpoints";
import { useNotifications } from "../notifications/NotificationsProvider";
import type { Food } from "../types/api";

export type FoodAction = "consume" | "waste" | "delete";

interface Options {
  /** Called with the updated item (consume/waste) or null (delete). */
  onDone: (action: FoodAction, food: Food, updated: Food | null) => void;
}

export function useFoodActions({ onDone }: Options) {
  const toast = useToast();
  const notifications = useNotifications();
  const [pending, setPending] = useState<{ action: FoodAction; food: Food } | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!pending) return;
    const { action, food } = pending;
    setBusy(true);
    try {
      let updated: Food | null = null;
      if (action === "consume") {
        updated = await api.consumeFood(food.id);
        toast.success(`Marked “${food.name}” as eaten.`);
      } else if (action === "waste") {
        updated = await api.wasteFood(food.id);
        toast.success(`Recorded “${food.name}” as wasted.`);
      } else {
        await api.deleteFood(food.id);
        toast.success(`Deleted “${food.name}”.`);
      }
      setPending(null);
      notifications.refresh(); // reminders for this item may have been removed
      onDone(action, food, updated);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Something went wrong. Please try again.");
      setPending(null);
    } finally {
      setBusy(false);
    }
  }

  let dialog: ReactNode = null;
  if (pending) {
    const { action, food } = pending;
    const expired = food.status === "expired";
    const common = { open: true, busy, onConfirm: confirm, onCancel: () => setPending(null) };

    if (action === "consume") {
      dialog = (
        <ConfirmDialog
          {...common}
          title={`Mark “${food.name}” as eaten?`}
          description={
            expired
              ? "UseItUp does not recommend eating food that is past its date. Only continue if you have already eaten it."
              : "It will move out of your active inventory. This can't be changed later."
          }
          confirmLabel={expired ? "I already ate it" : "Mark as eaten"}
        >
          {expired && <CautionNote food={food} />}
        </ConfirmDialog>
      );
    } else if (action === "waste") {
      dialog = (
        <ConfirmDialog
          {...common}
          tone="danger-soft"
          title={expired ? `Discard “${food.name}”?` : `Mark “${food.name}” as wasted?`}
          description="It will be recorded in your waste statistics. This can't be changed later."
          confirmLabel={expired ? "Discard it" : "Mark as wasted"}
        />
      );
    } else {
      dialog = (
        <ConfirmDialog
          {...common}
          tone="danger"
          title={`Delete “${food.name}”?`}
          description="It will be removed from your inventory and statistics. This can't be undone."
          confirmLabel="Delete"
        />
      );
    }
  }

  return {
    request: (action: FoodAction, food: Food) => setPending({ action, food }),
    busyId: busy ? (pending?.food.id ?? null) : null,
    dialog,
  };
}
