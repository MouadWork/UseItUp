import { Coins, Globe2, LogOut, Mail, UserRound } from "lucide-react";
import { useState } from "react";

import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Card, SectionHeader } from "../components/ui/Card";
import { initials } from "../lib/format";

/**
 * M2 version: shows the real profile from the API and lets the user sign out.
 * Editing name, time zone and currency is added in M6.
 */
export function ProfilePage() {
  const { profile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  if (!profile) return null; // ProtectedRoute guarantees a profile

  const rows = [
    { icon: UserRound, label: "Name", value: profile.display_name || "Not set" },
    { icon: Mail, label: "Email", value: profile.email || "—" },
    { icon: Globe2, label: "Time zone", value: profile.timezone },
    { icon: Coins, label: "Currency", value: `${profile.currency.name} (${profile.currency.symbol})` },
  ];

  return (
    <>
      <PageHeader title="Profile & settings" description="Your account details. Editing settings arrives in milestone M6." />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-brand-600 text-lg font-bold text-white">
              {initials(profile.display_name, profile.email)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{profile.display_name || "Your account"}</p>
              <p className="truncate text-sm text-muted">{profile.email}</p>
            </div>
          </div>
          <dl className="mt-6 divide-y divide-line">
            {rows.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-3 py-3">
                <Icon className="size-4 text-muted" aria-hidden />
                <dt className="w-28 text-sm text-muted">{label}</dt>
                <dd className="min-w-0 flex-1 truncate text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="h-fit p-5 sm:p-6">
          <SectionHeader title="Session" description="Sign out of UseItUp on this device." />
          <Button
            variant="secondary"
            icon={LogOut}
            fullWidth
            className="mt-4"
            loading={signingOut}
            onClick={async () => {
              setSigningOut(true);
              try {
                await signOut(); // ProtectedRoute then redirects to /login
              } catch {
                setSigningOut(false);
              }
            }}
          >
            Sign out
          </Button>
        </Card>
      </div>
    </>
  );
}
