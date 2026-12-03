/**
 * "Eat First" and "needs a decision" come straight from
 * GET /api/dashboard/summary (eat_first / needs_decision). The rule for which
 * items qualify, and their order, live in the Python priority engine.
 */
import { ArrowRight, CircleCheck, PartyPopper, ShieldAlert, Utensils } from "lucide-react";
import { Link } from "react-router";

import type { FoodAction } from "../../hooks/useFoodActions";
import type { ApiError } from "../../lib/api";
import { cn } from "../../lib/cn";
import type { Food } from "../../types/api";
import { Button } from "../ui/Button";
import { Skeleton } from "../ui/States";
import { CategoryIcon } from "./CategoryIcon";
import { Countdown, ExpiryLabel, PriorityBadge } from "./FoodBits";

interface EatFirstSectionProps {
  items: Food[] | null;
  needsDecision: Food[] | null;
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  onAction: (action: FoodAction, food: Food) => void;
}

const TONE: Record<string, string> = {
  critical: "from-orange-50 ring-orange-200/80",
  high: "from-amber-50 ring-amber-200/80",
};

export function EatFirstSection({ items, needsDecision, loading, error, onRetry, onAction }: EatFirstSectionProps) {
  const expiredCount = needsDecision?.length ?? 0;

  return (
    <section aria-labelledby="eat-first-title" className="mb-8">
      {expiredCount > 0 && (
        <Link
          to="/inventory?status=expired"
          className="mb-4 flex items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-inset ring-rose-200 transition hover:bg-rose-100/70"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-rose-600 ring-1 ring-rose-200">
            <ShieldAlert className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {expiredCount === 1 ? "1 item is past its date" : `${expiredCount} items are past their date`}
            </span>
            <span className="block text-rose-800/80">Check and discard them so your inventory stays accurate.</span>
          </span>
          <span className="hidden items-center gap-1 font-semibold sm:inline-flex">
            Review <ArrowRight className="size-4" aria-hidden />
          </span>
        </Link>
      )}

      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-orange-100 text-orange-600">
            <Utensils className="size-4" aria-hidden />
          </span>
          <div>
            <h2 id="eat-first-title" className="text-lg font-extrabold tracking-tight">Eat first</h2>
            <p className="text-xs text-muted">The most urgent food in your kitchen, based on its dates.</p>
          </div>
        </div>
      </div>

      {loading && !items ? (
        <div className="flex gap-3 overflow-hidden">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 w-72 shrink-0 rounded-2xl" />
          ))}
        </div>
      ) : error && !items ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-line">
          <span className="text-muted">Couldn't load your Eat First list.</span>
          <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>
        </div>
      ) : items && items.length > 0 ? (
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 xl:grid-cols-3">
          {items.map((food, index) => (
            <li key={food.id} className="w-[82%] shrink-0 snap-start sm:w-auto">
              <article
                data-testid="eat-first-card"
                className={cn(
                  "flex h-full flex-col rounded-2xl bg-gradient-to-br to-white p-4 shadow-card ring-1 animate-fade-up",
                  TONE[food.priority ?? ""] ?? "from-white ring-line",
                )}
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <div className="flex items-start gap-3">
                  <CategoryIcon category={food.category} imageUrl={food.image_url} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/inventory/${food.id}`} className="block truncate font-bold hover:text-brand-700">
                      {food.name}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      <ExpiryLabel food={food} />
                    </p>
                  </div>
                  <PriorityBadge food={food} />
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-ink-soft">{food.reason}</p>
                <div className="mt-auto flex items-center justify-between pt-4">
                  <Countdown food={food} className="text-sm" />
                  <Button size="sm" icon={CircleCheck} onClick={() => onAction("consume", food)}>
                    Ate it
                  </Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl bg-brand-50/70 px-4 py-4 text-sm text-brand-900 ring-1 ring-inset ring-brand-100">
          <PartyPopper className="size-5 shrink-0 text-brand-600" aria-hidden />
          <span>
            <span className="font-semibold">Nothing urgent right now.</span>{" "}
            <span className="text-brand-800/80">Items appear here as their dates get close.</span>
          </span>
        </div>
      )}
    </section>
  );
}
