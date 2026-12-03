/**
 * Impact charts. They only *draw* the values returned by
 * GET /api/dashboard/impact (daily counts and amounts computed in Python);
 * nothing is summed, averaged or estimated here.
 */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatLongDate, formatMoney, formatPercent } from "../../lib/format";
import type { Currency, DailyImpact, ImpactPeriod, InventorySummary } from "../../types/api";

export const CHART_COLORS = {
  eaten: "#22a861", // brand-500
  wasted: "#fb7185", // rose-400
  grid: "#e4ece6",
  axis: "#6b7c73",
};

const AXIS_PROPS = {
  tickLine: false,
  axisLine: false,
  tick: { fill: CHART_COLORS.axis, fontSize: 12 },
} as const;

function calendarDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** X-axis label: weekday for the week view, day + month for the month view. */
export function dayTick(iso: string, period: ImpactPeriod): string {
  const options: Intl.DateTimeFormatOptions = period === "week" ? { weekday: "short" } : { day: "numeric", month: "short" };
  return new Intl.DateTimeFormat("en", options).format(calendarDate(iso));
}

// --- Tooltip ------------------------------------------------------------------------

interface TipItem {
  name?: string | number;
  value?: unknown;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: readonly TipItem[];
  label?: unknown;
  format: (value: number) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl bg-ink px-3.5 py-2.5 text-xs text-white shadow-lift" role="status">
      <p className="mb-1.5 font-semibold text-white/90">{typeof label === "string" ? formatLongDate(label) : ""}</p>
      <ul className="space-y-1">
        {payload.map((item) => (
          <li key={String(item.name)} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
            <span className="text-white/75">{item.name}</span>
            <span className="ml-auto pl-4 font-semibold tabular-nums">{format(Number(item.value ?? 0))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-ink-soft">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: i.color }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// --- Daily activity (counts) ----------------------------------------------------------

export function ActivityChart({ timeline, period }: { timeline: DailyImpact[]; period: ImpactPeriod }) {
  return (
    <div>
      <Legend items={[{ label: "Eaten", color: CHART_COLORS.eaten }, { label: "Wasted", color: CHART_COLORS.wasted }]} />
      <div className="mt-3 h-64" data-testid="activity-chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={timeline} margin={{ top: 8, right: 8, left: -24, bottom: 0 }} barGap={3}>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="4 4" />
            <XAxis dataKey="day" {...AXIS_PROPS} tickFormatter={(d: string) => dayTick(d, period)} interval={period === "month" ? 4 : 0} minTickGap={8} />
            <YAxis {...AXIS_PROPS} allowDecimals={false} width={48} />
            <Tooltip
              cursor={{ fill: "#effcf3" }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} format={(v) => `${v} ${v === 1 ? "item" : "items"}`} />}
            />
            <Bar dataKey="consumed_count" name="Eaten" fill={CHART_COLORS.eaten} radius={[6, 6, 0, 0]} maxBarSize={26} animationDuration={500} />
            <Bar dataKey="wasted_count" name="Wasted" fill={CHART_COLORS.wasted} radius={[6, 6, 0, 0]} maxBarSize={26} animationDuration={500} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// --- Daily value (money) ----------------------------------------------------------------

export function ValueChart({ timeline, period, currency }: { timeline: DailyImpact[]; period: ImpactPeriod; currency: Currency }) {
  const money = (v: number) => formatMoney(v, currency);
  return (
    <div>
      <Legend items={[{ label: "Saved (estimate)", color: CHART_COLORS.eaten }, { label: "Wasted (estimate)", color: CHART_COLORS.wasted }]} />
      <div className="mt-3 h-64" data-testid="value-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={timeline} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="savedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART_COLORS.eaten} stopOpacity={0.35} />
                <stop offset="100%" stopColor={CHART_COLORS.eaten} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="wastedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART_COLORS.wasted} stopOpacity={0.25} />
                <stop offset="100%" stopColor={CHART_COLORS.wasted} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="4 4" />
            <XAxis dataKey="day" {...AXIS_PROPS} tickFormatter={(d: string) => dayTick(d, period)} interval={period === "month" ? 4 : 0} minTickGap={8} />
            <YAxis {...AXIS_PROPS} width={64} tickFormatter={(v: number) => money(v)} />
            <Tooltip
              cursor={{ stroke: CHART_COLORS.grid }}
              content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} format={money} />}
            />
            {/* Linear + dots: one point per day, no invented in-between values */}
            <Area type="linear" dataKey="saved_value" name="Saved" stroke={CHART_COLORS.eaten} strokeWidth={2.5} fill="url(#savedFill)" dot={{ r: 2.5, fill: CHART_COLORS.eaten, strokeWidth: 0 }} activeDot={{ r: 5 }} animationDuration={500} />
            <Area type="linear" dataKey="wasted_value" name="Wasted" stroke={CHART_COLORS.wasted} strokeWidth={2} fill="url(#wastedFill)" dot={{ r: 2.5, fill: CHART_COLORS.wasted, strokeWidth: 0 }} activeDot={{ r: 5 }} animationDuration={500} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// --- All-time outcome (eaten vs wasted) --------------------------------------------------

export function OutcomeDonut({ summary }: { summary: InventorySummary }) {
  const data = [
    { name: "Eaten", value: summary.consumed_count, color: CHART_COLORS.eaten },
    { name: "Wasted", value: summary.wasted_count, color: CHART_COLORS.wasted },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[13rem]" data-testid="outcome-donut">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" paddingAngle={3} stroke="none" startAngle={90} endAngle={-270} animationDuration={600}>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          </Pie>
          <Tooltip content={(p) => <ChartTooltip active={p.active} payload={p.payload} label="" format={(v) => `${v} ${v === 1 ? "item" : "items"}`} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-3xl font-extrabold tracking-tight tabular-nums" data-testid="waste-rate">{formatPercent(summary.waste_rate)}</p>
          <p className="text-xs font-semibold text-muted">wasted</p>
        </div>
      </div>
    </div>
  );
}
