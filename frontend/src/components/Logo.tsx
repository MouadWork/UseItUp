import { cn } from "../lib/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden>
      <rect width="64" height="64" rx="18" className="fill-brand-600" />
      <path
        d="M44 16c-15 0-25 8-25 21 0 3 .7 5.6 2 7.8C24 33 31 26 40 23c-8 5-14 12-17 23 2 1.4 4.6 2 7.5 2C43 48 48 37 48 22c0-2 0-4-.4-6H44z"
        className="fill-brand-50"
      />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="text-lg font-extrabold tracking-tight text-ink">
          Use<span className="text-brand-600">It</span>Up
        </span>
      )}
    </span>
  );
}
