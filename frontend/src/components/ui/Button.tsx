import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ComponentType, ReactNode } from "react";
import { Link, type LinkProps } from "react-router";

import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "danger-soft";
type Size = "sm" | "md" | "lg";
type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

const base =
  "inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap " +
  "transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.98] " +
  "disabled:pointer-events-none disabled:opacity-55";

const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700",
  secondary: "bg-white text-ink ring-1 ring-line shadow-sm hover:bg-brand-50 hover:ring-brand-200",
  ghost: "text-ink-soft hover:bg-brand-50 hover:text-brand-800",
  danger: "bg-rose-600 text-white shadow-sm hover:bg-rose-700",
  "danger-soft": "bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

interface CommonProps {
  variant?: Variant;
  size?: Size;
  icon?: Icon;
  iconRight?: Icon;
  fullWidth?: boolean;
  children?: ReactNode;
  className?: string;
}

function Content({ icon: IconLeft, iconRight: IconRight, loading, children }: CommonProps & { loading?: boolean }) {
  return (
    <>
      {loading ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        IconLeft && <IconLeft className="size-4 shrink-0" aria-hidden />
      )}
      {children}
      {IconRight && !loading && <IconRight className="size-4 shrink-0" aria-hidden />}
    </>
  );
}

export interface ButtonProps extends CommonProps, Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  fullWidth,
  loading,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], fullWidth && "w-full", className)}
      {...rest}
    >
      <Content icon={icon} iconRight={iconRight} loading={loading}>
        {children}
      </Content>
    </button>
  );
}

export type ButtonLinkProps = CommonProps & LinkProps;

export function ButtonLink({
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  fullWidth,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], fullWidth && "w-full", className)} {...rest}>
      <Content icon={icon} iconRight={iconRight}>
        {children}
      </Content>
    </Link>
  );
}
