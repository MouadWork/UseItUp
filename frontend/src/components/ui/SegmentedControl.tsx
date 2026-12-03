import type { ReactNode } from "react";

import { cn } from "../../lib/cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  className?: string;
  size?: "sm" | "md";
}

/** Single-choice pill group (scrolls horizontally on narrow screens). */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  size = "md",
}: SegmentedControlProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("-mx-1 overflow-x-auto px-1 [scrollbar-width:none]", className)}>
      <div className="inline-flex min-w-max gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-inset ring-line/60">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg font-semibold whitespace-nowrap transition-all duration-150",
                size === "sm" ? "h-8 px-3 text-xs" : "h-9 px-3.5 text-sm",
                active ? "bg-white text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink",
              )}
            >
              {option.label}
              {option.count !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[0.6875rem] tabular-nums",
                    active ? "bg-brand-100 text-brand-800" : "bg-slate-200/80 text-muted",
                  )}
                >
                  {option.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
