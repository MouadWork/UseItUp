import { CircleAlert, LoaderCircle, RotateCw, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

import type { ApiError } from "../../lib/api";
import { cn } from "../../lib/cn";
import { Button } from "./Button";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn("inline-flex items-center gap-2 text-sm text-muted", className)}>
      <LoaderCircle className="size-5 animate-spin text-brand-600" aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function FullPageSpinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner label={label} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-slate-200/70", className)} aria-hidden />;
}

interface EmptyStateProps {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center animate-fade-in", className)}>
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
        {icon}
      </div>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface ErrorStateProps {
  error: ApiError;
  onRetry?: () => void;
  title?: string;
  className?: string;
}

export function ErrorState({ error, onRetry, title, className }: ErrorStateProps) {
  const offline = error.isNetworkError;
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center animate-fade-in", className)} role="alert">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
        {offline ? <WifiOff className="size-6" aria-hidden /> : <CircleAlert className="size-6" aria-hidden />}
      </div>
      <h3 className="text-base font-bold text-ink">
        {title ?? (offline ? "Can't reach UseItUp" : "Something went wrong")}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{error.message}</p>
      {onRetry && (
        <Button variant="secondary" icon={RotateCw} onClick={onRetry} className="mt-5">
          Try again
        </Button>
      )}
    </div>
  );
}

/** Inline error banner for forms and actions. */
export function Alert({
  tone = "error",
  title,
  children,
  className,
}: {
  tone?: "error" | "warning" | "info" | "success";
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const styles = {
    error: "bg-rose-50 text-rose-800 ring-rose-200",
    warning: "bg-amber-50 text-amber-900 ring-amber-200",
    info: "bg-sky-50 text-sky-900 ring-sky-200",
    success: "bg-brand-50 text-brand-900 ring-brand-200",
  }[tone];
  return (
    <div className={cn("rounded-xl px-4 py-3 text-sm ring-1 ring-inset", styles, className)} role={tone === "error" ? "alert" : "status"}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-0.5" : undefined}>{children}</div>}
    </div>
  );
}
