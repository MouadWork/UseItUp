/**
 * Small display pieces for a food item. They only present values computed by
 * the Python backend (priority, days_remaining, reason, caution).
 */
import { CalendarClock, CircleCheck, ShieldAlert, Trash2, TriangleAlert } from "lucide-react";

import { cn } from "../../lib/cn";
import { formatDate } from "../../lib/format";
import { DATE_TYPE_LABELS, PRIORITY_STYLES } from "../../lib/labels";
import type { Food } from "../../types/api";
import { Badge } from "../ui/Badge";

export function PriorityBadge({ food, className }: { food: Food; className?: string }) {
  if (food.status === "consumed") {
    return (
      <Badge tone="brand" className={className}>
        <CircleCheck className="size-3" aria-hidden /> Eaten
      </Badge>
    );
  }
  if (food.status === "wasted") {
    return (
      <Badge tone="neutral" className={className}>
        <Trash2 className="size-3" aria-hidden /> Wasted
      </Badge>
    );
  }
  const style = PRIORITY_STYLES[food.priority ?? "unknown"];
  return (
    <Badge toneClass={style.badge} dotClass={style.dot} className={className}>
      {style.label}
    </Badge>
  );
}

/** Human wording of the backend's days_remaining (no date maths here). */
export function countdownText(days: number | null): string | null {
  if (days === null) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days > 1) return `${days} days left`;
  return days === -1 ? "1 day ago" : `${-days} days ago`;
}

export function Countdown({ food, className }: { food: Food; className?: string }) {
  if (food.status === "consumed" || food.status === "wasted") return null;
  const text = countdownText(food.days_remaining);
  if (!text) return null;
  const urgent = food.priority === "critical" || food.priority === "expired";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-semibold tabular-nums",
        food.priority === "expired" ? "text-rose-600" : urgent ? "text-orange-600" : "text-muted",
        className,
      )}
    >
      <CalendarClock className="size-3.5" aria-hidden />
      {text}
    </span>
  );
}

/** "Use by 12 Mar" / "Best before 12 Mar" / "No expiry date". */
export function ExpiryLabel({ food, withYear = false }: { food: Food; withYear?: boolean }) {
  if (!food.expiration_date) return <>No expiry date</>;
  return (
    <>
      {DATE_TYPE_LABELS[food.date_type].label} {formatDate(food.expiration_date, withYear)}
    </>
  );
}

export function CautionNote({ food, className }: { food: Food; className?: string }) {
  if (!food.caution) return null;
  const severe = food.status === "expired";
  const Icon = severe ? ShieldAlert : TriangleAlert;
  return (
    <p
      className={cn(
        "flex gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed ring-1 ring-inset",
        severe ? "bg-rose-50 text-rose-800 ring-rose-200" : "bg-amber-50/80 text-amber-900 ring-amber-200",
        className,
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{food.caution}</span>
    </p>
  );
}
