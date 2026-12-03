/**
 * In-app expiration reminders. The backend creates them (today / tomorrow /
 * within 3 days), prevents duplicates and writes the message text; this page
 * lists them and marks them as read.
 */
import { AlarmClock, BellOff, CalendarClock, Check, CheckCheck, ChevronRight, Hourglass, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/States";
import { useToast } from "../components/ui/Toast";
import { useApi } from "../hooks/useApi";
import { ApiError } from "../lib/api";
import { cn } from "../lib/cn";
import { api } from "../lib/endpoints";
import { formatDate, formatRelative } from "../lib/format";
import { useNotifications } from "../notifications/NotificationsProvider";
import type { AppNotification, NotificationKind, NotificationList } from "../types/api";

const KIND: Record<NotificationKind, { label: string; icon: LucideIcon; tile: string }> = {
  today: { label: "Today", icon: AlarmClock, tile: "bg-rose-50 text-rose-600 ring-rose-100" },
  tomorrow: { label: "Tomorrow", icon: Hourglass, tile: "bg-orange-50 text-orange-600 ring-orange-100" },
  soon: { label: "Soon", icon: CalendarClock, tile: "bg-amber-50 text-amber-700 ring-amber-100" },
};

type View = "all" | "unread";

function withRead(list: NotificationList, updated: AppNotification): NotificationList {
  const items = list.items.map((n) => (n.id === updated.id ? updated : n));
  return { items, unread_count: items.filter((n) => !n.read).length };
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { setUnread } = useNotifications();
  const list = useApi((signal) => api.notifications({ signal }), []);
  const [view, setView] = useState<View>("all");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (list.data) setUnread(list.data.unread_count);
  }, [list.data, setUnread]);

  async function markRead(notification: AppNotification): Promise<boolean> {
    if (notification.read) return true;
    try {
      const updated = await api.markNotificationRead(notification.id);
      list.setData((current) => withRead(current ?? { items: [], unread_count: 0 }, updated));
      return true;
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Couldn't update the notification.");
      return false;
    }
  }

  async function open(notification: AppNotification) {
    setBusy(notification.id);
    await markRead(notification);
    setBusy(null);
    navigate(`/inventory/${notification.food_id}`);
  }

  async function markAllRead() {
    if (!list.data) return;
    setBusy("all");
    // No bulk endpoint: mark each unread reminder through the existing API.
    for (const n of list.data.items.filter((item) => !item.read)) {
      if (!(await markRead(n))) break;
    }
    setBusy(null);
  }

  const data = list.data;
  const unread = data?.unread_count ?? 0;
  const items = data ? (view === "unread" ? data.items.filter((n) => !n.read) : data.items) : [];

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Reminders for food that's close to its date. Tap one to open the item."
        actions={
          unread > 0 ? (
            <Button variant="secondary" icon={CheckCheck} loading={busy === "all"} disabled={busy !== null} onClick={markAllRead}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />

      {data && data.items.length > 0 && (
        <SegmentedControl<View>
          label="Show"
          value={view}
          onChange={setView}
          className="mb-4"
          options={[
            { value: "all", label: "All", count: data.items.length },
            { value: "unread", label: "Unread", count: unread },
          ]}
        />
      )}

      {list.loading && !data ? (
        <Card className="divide-y divide-line/70" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-4 p-5">
              <Skeleton className="size-11 rounded-xl" />
              <div className="flex-1 space-y-2 pt-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </Card>
      ) : list.error && !data ? (
        <Card>
          <ErrorState error={list.error} onRetry={list.reload} />
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BellOff className="size-6" aria-hidden />}
            title={view === "unread" && data && data.items.length > 0 ? "No unread reminders" : "You're all caught up"}
            description="When food gets close to its date, a reminder will appear here."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line/70" data-testid="notification-list">
            {items.map((n) => {
              const kind = KIND[n.kind];
              const Icon = kind.icon;
              return (
                <li key={n.id} data-testid="notification" data-read={n.read} className={cn("relative flex items-center gap-3 px-4 py-4 transition sm:px-5", !n.read && "bg-brand-50/40")}>
                  {!n.read && <span aria-hidden className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-brand-500" />}
                  <button
                    type="button"
                    onClick={() => open(n)}
                    disabled={busy !== null}
                    className="flex min-w-0 flex-1 items-center gap-4 text-left outline-none focus-visible:underline"
                  >
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset", kind.tile)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span data-testid="notification-message" className={cn("block text-sm leading-snug", n.read ? "text-ink-soft" : "font-semibold text-ink")}>
                        {n.message}
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {kind.label} · Date {formatDate(n.expiration_date)} · {formatRelative(n.created_at)}
                        {!n.read && <span className="sr-only"> · Unread</span>}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </button>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={async () => {
                        setBusy(n.id);
                        await markRead(n);
                        setBusy(null);
                      }}
                      disabled={busy !== null}
                      aria-label={`Mark as read: ${n.message}`}
                      title="Mark as read"
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-muted ring-1 ring-line transition hover:bg-white hover:text-brand-700"
                    >
                      <Check className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
