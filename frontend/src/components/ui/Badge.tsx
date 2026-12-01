import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

type Tone = "neutral" | "brand" | "rose" | "orange" | "amber" | "teal";

const tones: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
};

interface BadgeProps {
  children: ReactNode;
  tone?: Tone;
  /** Use explicit classes instead of a tone (e.g. from PRIORITY_STYLES). */
  toneClass?: string;
  dotClass?: string;
  className?: string;
}

export function Badge({ children, tone = "neutral", toneClass, dotClass, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap",
        toneClass ?? tones[tone],
        className,
      )}
    >
      {dotClass && <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden />}
      {children}
    </span>
  );
}
