/**
 * Impact dashboard. Every number comes from GET /api/dashboard/impact
 * (period totals, daily timeline, all-time savings, inventory summary);
 * savings rules, waste rate and rounding all live in the Python backend.
 */
import {
  ArrowRight,
  BadgeCheck,
  CalendarX2,
  ChartColumn,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  Leaf,
  Refrigerator,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router";

import { useAuth } from "../auth/AuthProvider";
import { ActivityChart, OutcomeDonut, ValueChart } from "../components/impact/ImpactCharts";
import { PageHeader } from "../components/layout/PageHeader";
import { Badge } from "../components/ui/Badge";
import { ButtonLink } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { EmptyState, ErrorState, Skeleton } from "../components/ui/States";
import { useApi } from "../hooks/useApi";
import { cn } from "../lib/cn";
import { api } from "../lib/endpoints";
import { formatDate, formatMoney, formatPercent } from "../lib/format";
import type { Currency, Impact, ImpactPeriod } from "../types/api";

const PERIOD_LABEL: Record<ImpactPeriod, string> = { week: "Last 7 days", month: "Last 30 days" };

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// --- Pieces -----------------------------------------------------------------------------

function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  testId,
}: {
  label: string;
  value: string;
  hint: ReactNode;
  icon: LucideIcon;
  tone: "rose" | "teal" | "slate";
  testId: string;
}) {
  const tones = {
    rose: "bg-rose-50 text-rose-600 ring-rose-100",
    teal: "bg-teal-50 text-teal-600 ring-teal-100",
    slate: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  return (
    <Card className="p-5">
      <span className={cn("grid size-9 place-items-center rounded-xl ring-1 ring-inset", tones[tone])}>
        <Icon className="size-4" aria-hidden />
      </span>
      <p className="mt-4 text-sm font-semibold text-ink-soft">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums" data-testid={testId}>{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

function SavedHero({ data, currency }: { data: Impact; currency: Currency }) {
  const t = data.period_totals;
  const all = data.all_time;
  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-700 p-6 text-white shadow-lift sm:col-span-2 lg:col-span-1 lg:row-span-2 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(36rem_22rem_at_0%_0%,rgb(70_198_127/0.45),transparent_60%),radial-gradient(26rem_18rem_at_100%_100%,rgb(5_40_23/0.55),transparent_60%)]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 -right-20 size-64 rounded-full border border-white/10" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-brand-100">
            <Leaf className="size-4" aria-hidden /> Money saved · {PERIOD_LABEL[data.period]}
          </p>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold ring-1 ring-white/20">Estimate</span>
        </div>
        <p className="mt-3 text-5xl font-extrabold tracking-tight tabular-nums" data-testid="period-saved">
          {formatMoney(t.saved_value, currency)}
        </p>
        <p className="mt-2 text-sm text-brand-50/85">
          From food you ate on or before its date, using the prices you entered.
        </p>
        <div className="mt-auto pt-6">
          <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-100/80">All time</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums" data-testid="alltime-saved">{formatMoney(all.saved_value, currency)}</p>
            <p className="text-sm text-brand-50/80">{plural(all.saved_count, "item")} eaten in time</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ChartCard({
  title,
  description,
  icon: Icon,
  children,
  empty,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  children: ReactNode;
  empty: boolean;
}) {
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
          <Icon className="size-4" aria-hidden />
        </span>
        <div>
          <h2 className="font-bold tracking-tight">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
      </div>
      <div className="relative">
        {children}
        {empty && (
          <div className="absolute inset-0 top-6 grid place-items-center rounded-xl bg-white/70 backdrop-blur-[1px]">
            <p className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-muted shadow-card ring-1 ring-line">
              No food finished in this period
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

function BreakdownRow({ icon: Icon, tone, label, value, testId }: { icon: LucideIcon; tone: string; label: ReactNode; value: number; testId: string }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Icon className={cn("size-4 shrink-0", tone)} aria-hidden />
      <span className="flex-1 text-sm text-ink-soft">{label}</span>
      <span className="text-sm font-bold tabular-nums" data-testid={testId}>{value}</span>
    </li>
  );
}

/** Screen-reader (and test) table with the exact values behind the charts. */
function TimelineTable({ data, currency }: { data: Impact; currency: Currency }) {
  // sr-only goes on a wrapper: a <table> can't shrink to 1px and would widen the page.
  return (
    <div className="sr-only">
    <table data-testid="impact-table">
      <caption>Daily impact, {PERIOD_LABEL[data.period]}</caption>
      <thead>
        <tr><th>Day</th><th>Eaten</th><th>Wasted</th><th>Saved (estimate)</th><th>Wasted value (estimate)</th></tr>
      </thead>
      <tbody>
        {data.timeline.map((d) => (
          <tr key={d.day} data-day={d.day}>
            <td>{d.day}</td>
            <td>{d.consumed_count}</td>
            <td>{d.wasted_count}</td>
            <td>{formatMoney(d.saved_value, currency)}</td>
            <td>{formatMoney(d.wasted_value, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function ImpactSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
        <Skeleton className="h-64 rounded-3xl sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:h-auto" />
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}

// --- Page -------------------------------------------------------------------------------------

export function ImpactPage() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const period: ImpactPeriod = params.get("period") === "month" ? "month" : "week";
  const impact = useApi((signal) => api.impact(period, { signal }), [period]);

  if (!profile) return null;
  const currency = profile.currency;
  const data = impact.data;
  const switching = impact.loading && data !== null && data.period !== period;

  const header = (
    <PageHeader
      title="Your impact"
      description="The food and money you save by eating things before they go off."
      actions={
        <SegmentedControl<ImpactPeriod>
          label="Period"
          value={period}
          onChange={(p) => setParams(p === "week" ? {} : { period: p }, { replace: true })}
          options={[
            { value: "week", label: "This week" },
            { value: "month", label: "Last 30 days" },
          ]}
        />
      }
    />
  );

  if (impact.loading && !data) return <>{header}<ImpactSkeleton /></>;
  if (impact.error && !data) {
    return (
      <>
        {header}
        <Card><ErrorState error={impact.error} onRetry={impact.reload} title="We couldn't load your impact" /></Card>
      </>
    );
  }
  if (!data) return null;

  const s = data.summary;
  const all = data.all_time;
  const t = data.period_totals;
  const neverFinished = s.consumed_count + s.wasted_count === 0;
  const periodEmpty = t.consumed_count + t.wasted_count === 0;

  if (neverFinished) {
    return (
      <>
        {header}
        <Card>
          <EmptyState
            icon={<ChartColumn className="size-6" aria-hidden />}
            title="Your impact starts with your first meal"
            description="When you mark food as eaten or wasted, UseItUp shows the food and money you saved here."
            action={<ButtonLink to="/inventory" icon={Refrigerator}>Go to my inventory</ButtonLink>}
          />
        </Card>
      </>
    );
  }

  return (
    <>
      {header}
      <div className={cn("space-y-6 transition-opacity sm:space-y-8", switching && "opacity-60")} aria-busy={switching || undefined}>
        <p className="-mt-2 text-sm text-muted" data-testid="period-range">
          {PERIOD_LABEL[data.period]} · {formatDate(data.start)} – {formatDate(data.end, true)}
          {impact.error && <span className="ml-2 font-semibold text-rose-600">Couldn't refresh. <button className="underline" onClick={impact.reload}>Try again</button></span>}
        </p>

        {/* Headline metrics for the selected period */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
          <SavedHero data={data} currency={currency} />
          <MetricTile label="Food eaten" value={String(t.consumed_count)} hint={PERIOD_LABEL[data.period]} icon={CircleCheck} tone="teal" testId="period-eaten" />
          <MetricTile label="Food wasted" value={String(t.wasted_count)} hint={PERIOD_LABEL[data.period]} icon={Trash2} tone="rose" testId="period-wasted" />
          <MetricTile
            label="Value wasted"
            value={formatMoney(t.wasted_value, currency)}
            hint={<Badge tone="rose" className="mt-0.5">Estimate</Badge>}
            icon={CalendarX2}
            tone="rose"
            testId="period-wasted-value"
          />
          <MetricTile
            label="Waste rate (all time)"
            value={formatPercent(s.waste_rate)}
            hint="Share of finished food that was wasted"
            icon={ChartColumn}
            tone="slate"
            testId="waste-rate-tile"
          />
        </div>

        {/* Charts (grid-cols-1 + min-w-0 stop the SVGs from widening the page on phones) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <ChartCard title="Eaten vs. wasted" description="Items finished each day." icon={ChartColumn} empty={periodEmpty}>
            <ActivityChart timeline={data.timeline} period={data.period} />
          </ChartCard>
          <ChartCard title="Money saved vs. wasted" description="Estimated value per day, from your prices." icon={Leaf} empty={periodEmpty}>
            <ValueChart timeline={data.timeline} period={data.period} currency={currency} />
          </ChartCard>
        </div>
        <TimelineTable data={data} currency={currency} />

        {/* All-time outcome + transparent breakdown */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <Card className="p-5 sm:p-6">
            <h2 className="font-bold tracking-tight">All-time outcome</h2>
            <p className="text-sm text-muted">Everything you've finished so far.</p>
            <div className="mt-6 grid grid-cols-1 items-center gap-6 sm:grid-cols-[13rem_1fr] lg:grid-cols-1 xl:grid-cols-[13rem_1fr]">
              <OutcomeDonut summary={s} />
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-brand-50/70 p-3 ring-1 ring-inset ring-brand-100">
                  <dt className="text-xs font-semibold text-brand-800">Eaten</dt>
                  <dd className="mt-1 text-xl font-extrabold tabular-nums text-brand-900" data-testid="alltime-eaten">{s.consumed_count}</dd>
                </div>
                <div className="rounded-xl bg-rose-50/70 p-3 ring-1 ring-inset ring-rose-100">
                  <dt className="text-xs font-semibold text-rose-800">Wasted</dt>
                  <dd className="mt-1 text-xl font-extrabold tabular-nums text-rose-900" data-testid="alltime-wasted">{s.wasted_count}</dd>
                </div>
                <div className="col-span-2 rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-line">
                  <dt className="text-xs font-semibold text-ink-soft">Value wasted (estimate)</dt>
                  <dd className="mt-1 text-xl font-extrabold tabular-nums" data-testid="alltime-wasted-value">{formatMoney(all.wasted_value, currency)}</dd>
                </div>
              </dl>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                <BadgeCheck className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-bold tracking-tight">How your savings are counted</h2>
                <p className="text-sm text-muted">Transparent rules, applied by UseItUp's Python engine.</p>
              </div>
            </div>
            <ul className="mt-4 divide-y divide-line/70">
              <BreakdownRow icon={CircleCheck} tone="text-brand-600" label="Eaten on or before the date: counted as saved" value={all.saved_count} testId="bd-saved" />
              <BreakdownRow icon={CircleDashed} tone="text-slate-500" label="…of which had no price, so no money value" value={all.unvalued_saved_count} testId="bd-unvalued-saved" />
              <BreakdownRow icon={CalendarX2} tone="text-amber-600" label="Eaten after the date: not counted" value={all.consumed_late_count} testId="bd-late" />
              <BreakdownRow icon={CircleHelp} tone="text-slate-500" label="Eaten without a date: not counted" value={all.consumed_undated_count} testId="bd-undated" />
              <BreakdownRow icon={Trash2} tone="text-rose-500" label="Wasted" value={all.wasted_count} testId="bd-wasted" />
              <BreakdownRow icon={CircleDashed} tone="text-slate-500" label="…of which had no price" value={all.unvalued_wasted_count} testId="bd-unvalued-wasted" />
            </ul>
            <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-muted" data-testid="savings-note">{all.note}</p>
            <ButtonLink to="/inventory/new" variant="ghost" size="sm" iconRight={ArrowRight} className="mt-3">
              Add prices to new items for better estimates
            </ButtonLink>
          </Card>
        </div>
      </div>
    </>
  );
}
