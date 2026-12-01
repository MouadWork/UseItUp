import { LogOut } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router";

import { Logo } from "../components/Logo";
import { Button } from "../components/ui/Button";
import { ErrorState, FullPageSpinner } from "../components/ui/States";
import { useAuth } from "./AuthProvider";

export interface RedirectState {
  from?: string;
}

/** Only signed-in users with a loaded profile get through; others go to /login. */
export function ProtectedRoute() {
  const { status, profile, profileError, reloadProfile, signOut } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner label="Checking your session" />;

  if (status === "signedOut") {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from } satisfies RedirectState} />;
  }

  if (!profile) {
    if (!profileError) return <FullPageSpinner label="Loading your profile" />;
    // Signed in, but the backend is unreachable or failing: keep the session and offer a retry.
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-md rounded-3xl bg-white shadow-card ring-1 ring-line">
          <div className="px-6 pt-6">
            <Logo />
          </div>
          <ErrorState error={profileError} onRetry={reloadProfile} title="We couldn't load your account" />
          <div className="border-t border-line px-6 py-4 text-center">
            <Button variant="ghost" size="sm" icon={LogOut} onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}

/** Login/register: signed-in users are sent back to where they were going. */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner label="Checking your session" />;
  if (status === "signedIn") {
    const from = (location.state as RedirectState | null)?.from;
    const target = from && from.startsWith("/") && !from.startsWith("//") ? from : "/";
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
