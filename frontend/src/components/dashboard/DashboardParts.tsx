/**
 * Dashboard building blocks. Every number shown here comes from
 * GET /api/dashboard/summary; nothing is recalculated in the browser.
 */
import {
  ArrowRight,
  ChartColumn,
  CircleCheck,
  Leaf,
  ListOrdered,
  PackagePlus,
  Plus,
  Refrigerator,
  Sparkles,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { cn } from "../../lib/cn";
import { formatLongDate, formatMoney, formatPercent } from "../../lib/format";
import type { Currency, DashboardSummary, Food } from "../../types/api";
import { ButtonLink } from "../ui/Button";
import { Card } from "../ui/Card";
import { CategoryIcon } from "../food/CategoryIcon";
import { Countdown, ExpiryLabel, PriorityBadge } from "../food/FoodBits";

function greeting(now = new Date()): string {
  const hour = now.getHours(); // display only
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

// --- Hero ---------------------------------------------------------------------------

export function DashboardHero({ data, currency }: { data: DashboardSummary; currency: Currency }) {
  const { summary, savings } = data;
  const firstName = data.display_name?.trim().split(/\s+/)[0];
  const inKitchen = summary.active_count + summary.expired_count;

  let headline: ReactNode;
  if (inKitchen === 0) headline = "Your kitchen is empty. Add what you bought to get started.";
  else if (summary.approaching_count > 0)
    headline = (
      <>
        <strong className="font-bold text-white">
          {summary.approaching_count} {summary.approaching_count === 1 ? "item" : "items"}
        </strong>{" "}
        should be eaten soon. Start with your Eat First list.
      </>
    );
  else if (summary.expired_count > 0) headline = "Nothing is about to expire, but some items are past their date.";
  else headline = "Nothing urgent today. Everything in your kitchen is in date.";

  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-700 p-6 text-white shadow-lift sm:p-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(40rem_24rem_at_0%_0%,rgb(70_198_127/0.45),transparent_60%),radial-gradient(30rem_20rem_at_100%_100%,rgb(5_40_23/0.55),transparent_60%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full border border-white/10" />
      <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-semibold text-brand-100/90">{formatLongDate(data.today)}</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-2 max-w-xl text-[0.9375rem] text-brand-50/85">{headline}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink to="/inventory/new" variant="secondary" icon={Plus}>
              Add food
            </ButtonLink>
            <Link
              to="/inventory"
              className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/10"
            >
              <Refrigerator className="size-4" aria-hidden /> View inventory
            </Link>
          </div>
        </div>

        <Link
          to="/impact"
          className="group block rounded-2xl bg-white/10 p-5 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/15 lg:min-w-[17rem]"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-100">
            <Leaf className="size-4" aria-hidden /> Estimated money saved
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums" data-testid="hero-saved">
            {formatMoney(savings.saved_value, currency)}
          </p>
          <p className="mt-1 text-sm text-brand-50/80">
            {savings.saved_count === 0
              ? "Eat food before its date to start saving."
              : `${savings.saved_count} ${savings.saved_count === 1 ? "item" : "items"} eaten in time`}
          </p>
          <p className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand-100/80 group-hover:text-white">
            Estimate · see your impact <ArrowRight className="size-3.5" aria-hidden />
          </p>
        </Link>
      </div>
    </section>
  );
}

// --- Stat tiles -----------------------------------------------------------------------

interface StatProps {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: "brand" | "orange" | "rose" | "slate" | "teal";
  hint?: string;
  to?: string;
  testId?: string;
}

const STAT_TONES = {
  brand: "bg-brand-50 text-brand-600 ring-brand-100",
  orange: "bg-orange-50 text-orange-600 ring-orange-100",
  rose: "bg-rose-50 text-rose-600 ring-rose-100",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
  teal: "bg-teal-50 text-teal-600 ring-teal-100",
};

export function StatTile({ label, value, icon: Icon, tone, hint, to, testId }: StatProps) {
  const body = (
    <>
      <div className="flex items-center justify-between">
        <span className={cn("grid size-9 place-items-center rounded-xl ring-1 ring-inset", STAT_TONES[tone])}>
          <Icon className="size-4" aria-hidden />
        </span>
        {to && <ArrowRight className="size-4 text-muted opacity-0 transition group-hover:opacity-100" aria-hidden />}
      </div>
      <p className="mt-4 text-3xl font-extrabold tracking-tight tabular-nums" data-testid={testId}>{value}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink-soft">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </>
  );
  const className = "group block rounded-2xl bg-surface p-4 shadow-card ring-1 ring-line/70 transition hover:shadow-lift sm:p-5";
  return to ? (
    <Link to={to} className={className}>{body}</Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export function StatGrid({ data }: { data: DashboardSummary }) {
  const s = data.summary;
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatTile label="Active items" value={s.active_count} icon={Refrigerator} tone="brand" hint="In date, in your kitchen" to="/inventory?status=active" testId="stat-active" />
      <StatTile label="Expiring soon" value={s.approaching_count} icon={Sparkles} tone="orange" hint="Your Eat First list" to="/inventory" testId="stat-approaching" />
      <StatTile label="Eaten" value={s.consumed_count} icon={CircleCheck} tone="teal" hint="Food you used up" to="/inventory?status=consumed" testId="stat-consumed" />
      <StatTile
        label="Wasted"
        value={s.wasted_count}
        icon={Trash2}
        tone="rose"
        hint={s.waste_rate === null ? "Nothing finished yet" : `${formatPercent(s.waste_rate)} of finished food`}
        to="/inventory?status=wasted"
        testId="stat-wasted"
      />
    </div>
  );
}

// --- Compact food lists --------------------------------------------------------------------

export function FoodRowList({
  title,
  description,
  icon: Icon,
  items,
  empty,
  testId,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  items: Food[];
  empty: string;
  testId: string;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-3 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200">
          <Icon className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="font-bold tracking-tight">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-muted">{empty}</p>
      ) : (
        <ul className="-mx-2 divide-y divide-line/70" data-testid={testId}>
          {items.map((food) => (
            <li key={food.id}>
              <Link to={`/inventory/${food.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-slate-50">
                <CategoryIcon category={food.category} imageUrl={food.image_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold" data-testid="row-name">{food.name}</p>
                  <p className="truncate text-xs text-muted"><ExpiryLabel food={food} /></p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <PriorityBadge food={food} />
                  <Countdown food={food} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// --- Impact snapshot ---------------------------------------------------------------------------

export function ImpactSnapshot({ data, currency }: { data: DashboardSummary; currency: Currency }) {
  const { savings, summary } = data;
  const finished = summary.consumed_count + summary.wasted_count;
  const eatenShare = finished === 0 ? 0 : (summary.consumed_count / finished) * 100; // bar width only

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
            <ChartColumn className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="font-bold tracking-tight">Your impact</h2>
            <p className="text-sm text-muted">Food you finished, and what happened to it.</p>
          </div>
        </div>
        <Link to="/impact" className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-brand-700 hover:underline sm:inline-flex">
          Details <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      {finished === 0 ? (
        <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-muted">
          Mark food as eaten or wasted and your impact will appear here.
        </p>
      ) : (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-rose-100" role="img" aria-label={`${summary.consumed_count} eaten, ${summary.wasted_count} wasted`}>
            <div className="h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${eatenShare}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs font-semibold">
            <span className="text-brand-700">{summary.consumed_count} eaten</span>
            <span className="text-rose-600">{summary.wasted_count} wasted</span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-brand-50/70 p-3 ring-1 ring-inset ring-brand-100">
              <dt className="text-xs font-semibold text-brand-800">Saved (estimate)</dt>
              <dd className="mt-1 text-lg font-extrabold tabular-nums text-brand-900" data-testid="impact-saved">
                {formatMoney(savings.saved_value, currency)}
              </dd>
            </div>
            <div className="rounded-xl bg-rose-50/70 p-3 ring-1 ring-inset ring-rose-100">
              <dt className="text-xs font-semibold text-rose-800">Wasted (estimate)</dt>
              <dd className="mt-1 text-lg font-extrabold tabular-nums text-rose-900" data-testid="impact-wasted">
                {formatMoney(savings.wasted_value, currency)}
              </dd>
            </div>
          </dl>
          {savings.unvalued_saved_count > 0 && (
            <p className="mt-3 text-xs text-muted">
              {savings.unvalued_saved_count} eaten {savings.unvalued_saved_count === 1 ? "item has" : "items have"} no price, so {savings.unvalued_saved_count === 1 ? "it isn't" : "they aren't"} included in the money saved.
            </p>
          )}
        </>
      )}
      <p className="mt-4 border-t border-line pt-3 text-xs text-muted">{savings.note}</p>
    </Card>
  );
}

// --- First-run guide --------------------------------------------------------------------------

const STEPS: Array<{ icon: LucideIcon; title: string; text: string }> = [
  { icon: PackagePlus, title: "Add your food", text: "Enter what's in your fridge and pantry, with the date on the pack." },
  { icon: ListOrdered, title: "Eat what matters first", text: "UseItUp ranks items by their dates and explains why." },
  { icon: ChartColumn, title: "See your impact", text: "Mark food as eaten or wasted to track savings." },
];

export function GettingStarted() {
  return (
    <Card className="p-6 sm:p-8">
      <h2 className="text-lg font-extrabold tracking-tight">Get started in three steps</h2>
      <ol className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-line/70">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-white text-brand-600 ring-1 ring-line">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-muted">Step {i + 1}</span>
            </div>
            <p className="mt-3 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>
      <ButtonLink to="/inventory/new" icon={Plus} className="mt-6">
        Add your first item
      </ButtonLink>
    </Card>
  );
}
