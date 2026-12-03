import { CircleCheck, PencilLine, Trash2 } from "lucide-react";
import { Link, useNavigate } from "react-router";

import type { FoodAction } from "../../hooks/useFoodActions";
import { cn } from "../../lib/cn";
import { formatMoney, formatQuantity, formatRelative } from "../../lib/format";
import { CATEGORY_LABELS, PRIORITY_STYLES } from "../../lib/labels";
import type { Currency, Food } from "../../types/api";
import { Button } from "../ui/Button";
import { Menu } from "../ui/Menu";
import { CategoryIcon } from "./CategoryIcon";
import { CautionNote, Countdown, ExpiryLabel, PriorityBadge } from "./FoodBits";

interface FoodCardProps {
  food: Food;
  currency: Currency;
  onAction: (action: FoodAction, food: Food) => void;
  highlight?: boolean;
}

export function FoodCard({ food, currency, onAction, highlight }: FoodCardProps) {
  const navigate = useNavigate();
  const finished = food.status === "consumed" || food.status === "wasted";
  const expired = food.status === "expired";
  const accent = finished ? "bg-slate-200" : PRIORITY_STYLES[food.priority ?? "unknown"].dot;
  const finishedAt = food.consumed_at ?? food.wasted_at;

  return (
    <article
      data-testid="food-card"
      className={cn(
        "group relative flex flex-col rounded-2xl bg-surface shadow-card ring-1 ring-line/70 transition-shadow duration-200 hover:shadow-lift",
        highlight && "ring-2 ring-brand-400",
        finished && "bg-white/70",
      )}
    >
      <span aria-hidden className={cn("absolute bottom-4 left-0 top-4 w-1 rounded-r-full", accent)} />

      <div className="flex items-start gap-3 p-4 pb-2 pl-5">
        <CategoryIcon category={food.category} imageUrl={food.image_url} className={cn(finished && "opacity-60 grayscale")} />
        <div className="min-w-0 flex-1">
          <Link
            to={`/inventory/${food.id}`}
            className={cn(
              "block truncate text-[0.9375rem] font-bold leading-snug text-ink outline-none hover:text-brand-700 focus-visible:underline",
              finished && "text-ink-soft",
            )}
          >
            {food.name}
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted">
            {formatQuantity(food.quantity, food.unit)} · {CATEGORY_LABELS[food.category]}
          </p>
        </div>
        <Menu
          label={`More actions for ${food.name}`}
          className="-mr-1.5 -mt-1"
          items={[
            { label: "Edit details", icon: PencilLine, onSelect: () => navigate(`/inventory/${food.id}`) },
            { label: "Delete", icon: Trash2, tone: "danger", onSelect: () => onAction("delete", food) },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5">
        <PriorityBadge food={food} />
        <Countdown food={food} />
      </div>

      <p className={cn("mt-2.5 px-5 text-sm leading-relaxed", finished ? "text-muted" : "text-ink-soft")}>
        {finished && finishedAt
          ? `${food.status === "consumed" ? "Eaten" : "Wasted"} ${formatRelative(finishedAt)}.`
          : food.reason}
      </p>

      {!finished && food.caution && <CautionNote food={food} className="mx-4 mt-3" />}

      <footer className="mt-auto flex items-center justify-between gap-3 px-5 pb-4 pt-4">
        <div className="min-w-0 text-xs text-muted">
          <p className="truncate font-medium text-ink-soft">
            <ExpiryLabel food={food} />
          </p>
          {food.price !== null && <p className="mt-0.5 tabular-nums">{formatMoney(food.price, currency)}</p>}
        </div>
        {!finished && (
          <div className="flex shrink-0 gap-1.5">
            {expired ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => onAction("consume", food)}>
                  Ate it
                </Button>
                <Button size="sm" variant="danger-soft" icon={Trash2} onClick={() => onAction("waste", food)}>
                  Discard
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => onAction("waste", food)} aria-label={`Mark ${food.name} as wasted`}>
                  Wasted
                </Button>
                <Button size="sm" variant="secondary" icon={CircleCheck} onClick={() => onAction("consume", food)}>
                  Ate it
                </Button>
              </>
            )}
          </div>
        )}
      </footer>
    </article>
  );
}
