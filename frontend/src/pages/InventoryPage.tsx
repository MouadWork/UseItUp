import { Plus, Refrigerator, SearchX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";

import { useAuth } from "../auth/AuthProvider";
import { EatFirstSection } from "../components/food/EatFirstSection";
import { FoodCard } from "../components/food/FoodCard";
import { InventoryFilters, type StatusFilter } from "../components/food/InventoryFilters";
import { PageHeader } from "../components/layout/PageHeader";
import { Button, ButtonLink } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Alert, EmptyState, ErrorState, Skeleton } from "../components/ui/States";
import { useApi } from "../hooks/useApi";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useFoodActions } from "../hooks/useFoodActions";
import { cn } from "../lib/cn";
import { api } from "../lib/endpoints";
import {
  DISPLAY_STATUSES,
  FOOD_CATEGORIES,
  PRIORITY_LEVELS,
  type DisplayStatus,
  type FoodCategory,
  type PriorityLevel,
} from "../types/api";

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | "" {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : "";
}

function CardSkeleton() {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line/70">
      <div className="flex gap-3">
        <Skeleton className="size-12 rounded-2xl" />
        <div className="flex-1 space-y-2 pt-1">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
      <Skeleton className="mt-4 h-5 w-24 rounded-full" />
      <Skeleton className="mt-3 h-4" />
      <Skeleton className="mt-5 h-8 w-1/2 ml-auto" />
    </div>
  );
}

export function InventoryPage() {
  const { profile } = useAuth();
  const location = useLocation();
  const highlight = (location.state as { highlight?: string } | null)?.highlight;
  const [params, setParams] = useSearchParams();

  // Filters live in the URL so refresh/back/links keep them.
  const q = params.get("q") ?? "";
  const category = oneOf<FoodCategory>(FOOD_CATEGORIES, params.get("category"));
  const status: StatusFilter = oneOf<DisplayStatus>(DISPLAY_STATUSES, params.get("status")) || "all";
  const priority = oneOf<PriorityLevel>(PRIORITY_LEVELS, params.get("priority"));
  const hasFilters = Boolean(q || category || status !== "all" || priority);

  const [search, setSearch] = useState(q);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  // The latest *intended* query string. setSearchParams' updater only sees the
  // params from the last render, so two quick updates (e.g. "Clear filters"
  // then a new filter) could resurrect old values. This ref follows the URL
  // when it really changes and is updated immediately by our own updates.
  const latestQuery = useRef(params.toString());
  const seenQuery = useRef(params.toString());
  if (params.toString() !== seenQuery.current) {
    seenQuery.current = params.toString();
    latestQuery.current = seenQuery.current;
  }

  function writeParams(next: URLSearchParams) {
    latestQuery.current = next.toString();
    setParams(next, { replace: true, state: location.state });
  }

  function updateParams(patch: Record<string, string>) {
    const next = new URLSearchParams(latestQuery.current);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    writeParams(next);
  }

  useEffect(() => {
    // Only react to the debounced text.
    if (debouncedSearch !== q) updateParams({ q: debouncedSearch });
  }, [debouncedSearch]);

  useEffect(() => {
    // Back/forward or "Clear filters" changed the URL: reflect it in the box.
    if (q !== debouncedSearch) setSearch(q);
  }, [q]);

  const list = useApi(
    (signal) =>
      api.listFoods(
        {
          q: q || undefined,
          category: category || undefined,
          status: status === "all" ? undefined : status,
          priority: priority || undefined,
        },
        { signal },
      ),
    [q, category, status, priority],
  );
  const summary = useApi((signal) => api.dashboard({ signal }), []);

  const actions = useFoodActions({
    onDone: () => {
      list.reload();
      summary.reload();
    },
  });

  if (!profile) return null;
  const counts = summary.data?.summary;
  const inKitchen = counts ? counts.active_count + counts.expired_count : null;

  function clearFilters() {
    setSearch("");
    writeParams(new URLSearchParams());
  }

  return (
    <>
      <PageHeader
        title="My inventory"
        description={
          inKitchen === null
            ? "Everything in your fridge and pantry."
            : inKitchen === 0
              ? "Nothing in your kitchen yet."
              : `${inKitchen} ${inKitchen === 1 ? "item" : "items"} in your kitchen right now.`
        }
        actions={
          // Phones use the floating "+" in the bottom navigation instead.
          <div className="hidden sm:block">
            <ButtonLink to="/inventory/new" icon={Plus}>
              Add food
            </ButtonLink>
          </div>
        }
      />

      <EatFirstSection
        items={summary.data?.eat_first ?? null}
        needsDecision={summary.data?.needs_decision ?? null}
        loading={summary.loading}
        error={summary.error}
        onRetry={summary.reload}
        onAction={actions.request}
      />

      <section aria-labelledby="all-items-title">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 id="all-items-title" className="text-lg font-extrabold tracking-tight">All items</h2>
          {list.data && (
            <p className="text-sm text-muted tabular-nums" aria-live="polite">
              {list.data.total} {list.data.total === 1 ? "result" : "results"}
            </p>
          )}
        </div>

        <InventoryFilters
          search={search}
          onSearch={setSearch}
          status={status}
          onStatus={(value) => updateParams({ status: value === "all" ? "" : value })}
          category={category}
          onCategory={(value) => updateParams({ category: value })}
          priority={priority}
          onPriority={(value) => updateParams({ priority: value })}
          onClear={clearFilters}
          hasFilters={hasFilters}
        />

        <div className="mt-5">
          {list.error && list.data && (
            <Alert tone="error" className="mb-4">
              {list.error.message}{" "}
              <button className="font-semibold underline" onClick={list.reload}>Try again</button>
            </Alert>
          )}

          {list.loading && !list.data ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
            </div>
          ) : list.error && !list.data ? (
            <Card>
              <ErrorState error={list.error} onRetry={list.reload} />
            </Card>
          ) : list.data && list.data.total === 0 ? (
            <Card>
              {hasFilters ? (
                <EmptyState
                  icon={<SearchX className="size-6" aria-hidden />}
                  title="No matching food"
                  description="Try a different search or remove some filters."
                  action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
                />
              ) : (
                <EmptyState
                  icon={<Refrigerator className="size-6" aria-hidden />}
                  title="Your kitchen is empty"
                  description="Add the food you have at home and UseItUp will tell you what to eat first."
                  action={<ButtonLink to="/inventory/new" icon={Plus}>Add your first item</ButtonLink>}
                />
              )}
            </Card>
          ) : list.data ? (
            <ul className={cn("grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3", list.loading && "opacity-60")}>
              {list.data.items.map((food) => (
                <li key={food.id} className="flex min-w-0">
                  <div className="flex w-full min-w-0 flex-col [&>article]:flex-1">
                    <FoodCard food={food} currency={profile.currency} onAction={actions.request} highlight={food.id === highlight} />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {actions.dialog}
    </>
  );
}
