import { Bell, ChartColumn, House, LogOut, Plus, Refrigerator, UserRound, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";

import { useAuth } from "../../auth/AuthProvider";
import { cn } from "../../lib/cn";
import { initials } from "../../lib/format";
import { Logo } from "../Logo";
import { useToast } from "../ui/Toast";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV: NavItem[] = [
  { to: "/", label: "Dashboard", icon: House, end: true },
  { to: "/inventory", label: "My inventory", icon: Refrigerator, end: true },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/impact", label: "Impact", icon: ChartColumn },
  { to: "/profile", label: "Profile & settings", icon: UserRound },
];

const MOBILE_NAV: NavItem[] = [
  { to: "/", label: "Home", icon: House, end: true },
  { to: "/inventory", label: "Inventory", icon: Refrigerator, end: true },
  { to: "/notifications", label: "Alerts", icon: Bell },
  { to: "/impact", label: "Impact", icon: ChartColumn },
];

interface AppShellProps {
  /** Unread reminders (wired to the API in M4). */
  unreadCount?: number;
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "grid min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[0.6875rem] font-bold leading-5 text-white tabular-nums",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> unread</span>
    </span>
  );
}

export function AppShell({ unreadCount = 0 }: AppShellProps) {
  const location = useLocation();
  const { profile, user, signOut } = useAuth();
  const toast = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const name = profile?.display_name || user?.displayName || null;
  const email = profile?.email ?? user?.email ?? null;
  const userLabel = initials(name, email);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut(); // ProtectedRoute then redirects to /login
    } catch {
      toast.error("Couldn't sign out. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-white/80 px-4 py-6 backdrop-blur lg:flex">
        <Logo className="px-2" />
        <NavLink
          to="/inventory/new"
          className="mt-8 flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-fab transition hover:bg-brand-700 active:scale-[0.98]"
        >
          <Plus className="size-4" aria-hidden /> Add food
        </NavLink>
        <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "group flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors",
                  isActive ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-slate-50 hover:text-ink",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn("size-5", isActive ? "text-brand-600" : "text-muted group-hover:text-ink-soft")} aria-hidden />
                  <span className="flex-1">{label}</span>
                  {to === "/notifications" && <CountBadge count={unreadCount} />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-sm font-bold text-white">
            {userLabel}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name || "Your account"}</p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="rounded-lg p-2 text-muted transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line/70 bg-canvas/85 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Logo />
          <NavLink
            to="/profile"
            aria-label="Profile and settings"
            className={({ isActive }) =>
              cn(
                "grid size-10 place-items-center rounded-full text-sm font-bold ring-1 transition",
                isActive ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-brand-800 ring-line",
              )
            }
          >
            {userLabel !== "?" ? userLabel : <UserRound className="size-5" aria-hidden />}
          </NavLink>
        </header>

        <main
          key={location.pathname}
          className="mx-auto w-full max-w-6xl flex-1 animate-fade-up px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10"
        >
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-2">
          {MOBILE_NAV.slice(0, 2).map((item) => (
            <MobileTab key={item.to} item={item} />
          ))}
          <div className="flex justify-center">
            <NavLink
              to="/inventory/new"
              aria-label="Add food"
              className="-mt-7 grid size-14 place-items-center rounded-2xl bg-brand-600 text-white shadow-fab ring-4 ring-canvas transition active:scale-95"
            >
              <Plus className="size-6" aria-hidden />
            </NavLink>
          </div>
          {MOBILE_NAV.slice(2).map((item) => (
            <MobileTab key={item.to} item={item} badge={item.to === "/notifications" ? unreadCount : 0} />
          ))}
        </div>
      </nav>
    </div>
  );
}

function MobileTab({ item, badge = 0 }: { item: NavItem; badge?: number }) {
  const { to, label, icon: Icon, end } = item;
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "relative flex flex-col items-center gap-1 py-1 text-[0.6875rem] font-semibold transition-colors",
          isActive ? "text-brand-700" : "text-muted",
        )
      }
    >
      <span className="relative">
        <Icon className="size-[1.375rem]" aria-hidden />
        <CountBadge count={badge} className="absolute -right-2.5 -top-1.5 min-w-4 px-1 text-[0.625rem] leading-4" />
      </span>
      {label}
    </NavLink>
  );
}
