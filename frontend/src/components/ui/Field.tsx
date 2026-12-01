import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

import { cn } from "../../lib/cn";

const control =
  "block w-full rounded-xl border-0 bg-white px-3.5 text-[0.9375rem] text-ink shadow-sm ring-1 ring-inset ring-line " +
  "placeholder:text-muted/70 transition-shadow duration-150 focus:outline-none focus:ring-2 focus:ring-brand-500 " +
  "disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-muted";

const invalid = "ring-rose-300 focus:ring-rose-500";

interface FieldShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}

/** Label + control + hint/error, with accessible wiring. */
export function FieldShell({ label, hint, error, required, className, children }: FieldShellProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-soft">
        {label}
        {required && <span className="ml-0.5 text-rose-500" aria-hidden>*</span>}
      </label>
      {children({ id, describedBy })}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : (
        hint && <p id={hintId} className="text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

interface InputFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  leading?: ReactNode;
  /** Interactive element on the right (e.g. show-password button). */
  trailing?: ReactNode;
}

export function InputField({ label, hint, error, required, className, leading, trailing, ...rest }: InputFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <div className="relative">
          {leading && (
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-muted">
              {leading}
            </span>
          )}
          <input
            id={id}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(control, "h-11", leading ? "pl-10" : undefined, trailing ? "pr-11" : undefined, error && invalid)}
            {...rest}
          />
          {trailing && <span className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</span>}
        </div>
      )}
    </FieldShell>
  );
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  options: Array<{ value: string; label: string }>;
}

export function SelectField({ label, hint, error, required, className, options, ...rest }: SelectFieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} className={className}>
      {({ id, describedBy }) => (
        <select
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(control, "h-11 appearance-none bg-[length:1.1rem] bg-[right_0.8rem_center] bg-no-repeat pr-10", error && invalid)}
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7c73' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
          }}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
