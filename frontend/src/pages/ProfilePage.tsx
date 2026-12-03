/**
 * Profile & settings: name, time zone and display currency, saved through
 * PATCH /api/users/me (validated by the backend). Changing the currency only
 * changes the label shown next to amounts: nothing is converted.
 */
import { CalendarDays, Coins, Globe2, Info, LockKeyhole, LogOut, Mail, RotateCcw, Save, TriangleAlert, UserRound } from "lucide-react";
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react";

import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { InputField, SelectField } from "../components/ui/Field";
import { Alert, Skeleton } from "../components/ui/States";
import { useToast } from "../components/ui/Toast";
import { useApi } from "../hooks/useApi";
import { useUnsavedChangesPrompt } from "../hooks/useUnsavedChangesPrompt";
import { ApiError } from "../lib/api";
import { api } from "../lib/endpoints";
import { formatDateTime, formatMoney, initials } from "../lib/format";
import { getBrowserTimeZone, listTimeZones } from "../lib/timezone";
import { useNotifications } from "../notifications/NotificationsProvider";
import type { Currency, Profile, ProfileUpdate } from "../types/api";

const NAME_MAX = 80; // backend ProfileUpdate.display_name max_length
const SAMPLE_AMOUNT = 12.5; // used only to preview formatting

interface Values {
  display_name: string;
  timezone: string;
  currency: string;
}
type Errors = Partial<Record<keyof Values, string>>;

function valuesFrom(profile: Profile): Values {
  return { display_name: profile.display_name ?? "", timezone: profile.timezone, currency: profile.currency.code };
}

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">{icon}</span>
        <div>
          <h2 className="font-bold tracking-tight">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </Card>
  );
}

export function ProfilePage() {
  const { profile, signOut, setProfile } = useAuth();
  if (!profile) return null; // ProtectedRoute guarantees a profile
  return <ProfileSettings key={profile.uid} profile={profile} onSaved={setProfile} onSignOut={signOut} />;
}

function ProfileSettings({ profile, onSaved, onSignOut }: { profile: Profile; onSaved: (p: Profile) => void; onSignOut: () => Promise<void> }) {
  const toast = useToast();
  const notifications = useNotifications();
  const currencies = useApi((signal) => api.currencies({ signal }), []);
  const saved = useMemo(() => valuesFrom(profile), [profile]);
  const [values, setValues] = useState<Values>(saved);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const changes = useMemo<ProfileUpdate>(() => {
    const patch: ProfileUpdate = {};
    if (values.display_name.trim() !== saved.display_name) patch.display_name = values.display_name.trim();
    if (values.timezone !== saved.timezone) patch.timezone = values.timezone;
    if (values.currency !== saved.currency) patch.currency = values.currency;
    return patch;
  }, [values, saved]);
  const dirty = Object.keys(changes).length > 0;
  const prompt = useUnsavedChangesPrompt(dirty && !saving);

  const browserZone = getBrowserTimeZone();
  const zones = useMemo(() => {
    const all = listTimeZones();
    return all.includes(saved.timezone) ? all : [saved.timezone, ...all];
  }, [saved.timezone]);

  const currencyList: Currency[] = currencies.data ?? [profile.currency];
  const selectedCurrency = currencyList.find((c) => c.code === values.currency) ?? profile.currency;
  const currencyChanged = values.currency !== saved.currency;

  const set = useCallback(<K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setFormError(null);
  }, []);

  function validate(): Errors {
    const found: Errors = {};
    const name = values.display_name.trim();
    if (!name) found.display_name = "Please enter your name.";
    else if (name.length > NAME_MAX) found.display_name = `Use at most ${NAME_MAX} characters.`;
    if (!values.timezone) found.timezone = "Please choose a time zone.";
    if (!values.currency) found.currency = "Please choose a currency.";
    return found;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    setFormError(null);
    try {
      const updated = await api.updateMe(changes);
      onSaved(updated); // app-wide: sidebar name, currency on every page
      if (changes.timezone) notifications.refresh(); // "today" may have changed
      toast.success(changes.currency ? `Settings saved. Amounts now show in ${updated.currency.code}.` : "Settings saved.");
    } catch (error) {
      if (error instanceof ApiError) {
        const fieldErrors = error.fieldErrors();
        const mapped: Errors = {};
        for (const key of ["display_name", "timezone", "currency"] as const) {
          if (fieldErrors[key]) mapped[key] = fieldErrors[key];
        }
        setErrors(mapped);
        setFormError(Object.keys(mapped).length > 0 ? null : error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Profile & settings" description="Your account, your time zone and how amounts are displayed." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-5" aria-label="Settings">
          {formError && <Alert tone="error" title="Couldn't save your settings">{formError}</Alert>}

          <Section icon={<UserRound className="size-4" aria-hidden />} title="Personal details" description="How UseItUp greets you.">
            <InputField
              label="Name"
              name="display_name"
              value={values.display_name}
              onChange={(e) => set("display_name", e.target.value)}
              maxLength={NAME_MAX}
              autoComplete="name"
              error={errors.display_name}
              required
            />
            <InputField
              label="Email"
              name="email"
              value={profile.email ?? ""}
              readOnly
              disabled
              leading={<Mail className="size-4" aria-hidden />}
              trailing={<LockKeyhole className="mr-2.5 size-4 text-muted" aria-hidden />}
              hint="Your sign-in email can't be changed here."
            />
          </Section>

          <Section
            icon={<Globe2 className="size-4" aria-hidden />}
            title="Time zone"
            description="UseItUp uses it to decide what “today” is for expiry dates and reminders."
          >
            <SelectField
              label="Time zone"
              name="timezone"
              value={values.timezone}
              onChange={(e) => set("timezone", e.target.value)}
              options={zones.map((z) => ({ value: z, label: z.replace(/_/g, " ") }))}
              error={errors.timezone}
            />
            {browserZone && browserZone !== values.timezone && (
              <button
                type="button"
                onClick={() => set("timezone", browserZone)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
              >
                <Globe2 className="size-4" aria-hidden /> Use this device's time zone ({browserZone.replace(/_/g, " ")})
              </button>
            )}
          </Section>

          <Section icon={<Coins className="size-4" aria-hidden />} title="Currency" description="The currency label used for prices and savings.">
            {currencies.loading && !currencies.data ? (
              <Skeleton className="h-11" />
            ) : (
              <SelectField
                label="Display currency"
                name="currency"
                value={values.currency}
                onChange={(e) => set("currency", e.target.value)}
                options={currencyList.map((c) => ({ value: c.code, label: `${c.code} · ${c.name} (${c.symbol})` }))}
                error={errors.currency}
              />
            )}
            {currencies.error && !currencies.data && (
              <Alert tone="warning">
                Couldn't load the list of currencies.{" "}
                <button type="button" className="font-semibold underline" onClick={currencies.reload}>Try again</button>
              </Alert>
            )}

            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-inset ring-line">
              <span className="text-muted">Amounts will look like</span>
              <span className="font-bold tabular-nums" data-testid="currency-preview">{formatMoney(SAMPLE_AMOUNT, selectedCurrency)}</span>
            </div>

            <div className="flex gap-3 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-950 ring-1 ring-inset ring-sky-200" data-testid="currency-explainer">
              <Info className="mt-0.5 size-4 shrink-0 text-sky-600" aria-hidden />
              <div className="space-y-1">
                <p className="font-semibold">Changing the currency changes the label only.</p>
                <p className="text-sky-900/85">
                  UseItUp does not convert amounts and does not use exchange rates. {profile.currency_note}
                </p>
              </div>
            </div>

            {currencyChanged && (
              <div className="flex gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-inset ring-amber-200" role="status" data-testid="currency-warning">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <p>
                  After saving, a price you entered as <strong>{formatMoney(SAMPLE_AMOUNT, profile.currency)}</strong> will be shown as{" "}
                  <strong>{formatMoney(SAMPLE_AMOUNT, selectedCurrency)}</strong>. The number stays the same.
                </p>
              </div>
            )}
          </Section>

          <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 rounded-2xl bg-white/95 p-2 shadow-lift ring-1 ring-line backdrop-blur lg:static lg:justify-end lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0 lg:backdrop-blur-none">
            <span className="hidden flex-1 text-sm text-muted lg:block">{dirty ? "You have unsaved changes." : "All changes saved."}</span>
            <Button
              variant="ghost"
              size="lg"
              icon={RotateCcw}
              disabled={!dirty || saving}
              onClick={() => {
                setValues(saved);
                setErrors({});
                setFormError(null);
              }}
            >
              Reset
            </Button>
            <Button type="submit" size="lg" icon={Save} loading={saving} disabled={!dirty} className="flex-1 lg:flex-none">
              Save changes
            </Button>
          </div>
        </form>

        <aside className="min-w-0 space-y-4">
          <Card className="p-5 sm:p-6 lg:sticky lg:top-10">
            <div className="flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-600 text-lg font-bold text-white">
                {initials(profile.display_name, profile.email)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-bold" data-testid="account-name">{profile.display_name || "Your account"}</p>
                <p className="truncate text-sm text-muted">{profile.email}</p>
              </div>
            </div>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center gap-2.5">
                <Globe2 className="size-4 text-muted" aria-hidden />
                <dt className="sr-only">Time zone</dt>
                <dd className="truncate" data-testid="account-timezone">{profile.timezone.replace(/_/g, " ")}</dd>
              </div>
              <div className="flex items-center gap-2.5">
                <Coins className="size-4 text-muted" aria-hidden />
                <dt className="sr-only">Currency</dt>
                <dd data-testid="account-currency">{profile.currency.name} ({profile.currency.symbol})</dd>
              </div>
              <div className="flex items-center gap-2.5">
                <CalendarDays className="size-4 text-muted" aria-hidden />
                <dt className="sr-only">Member since</dt>
                <dd className="text-muted">Member since {formatDateTime(profile.created_at)}</dd>
              </div>
            </dl>
            <Button
              variant="secondary"
              icon={LogOut}
              fullWidth
              className="mt-6"
              loading={signingOut}
              onClick={async () => {
                setSigningOut(true);
                try {
                  await onSignOut(); // ProtectedRoute then redirects to /login
                } catch {
                  setSigningOut(false);
                  toast.error("Couldn't sign out. Please try again.");
                }
              }}
            >
              Sign out
            </Button>
          </Card>
        </aside>
      </div>
      {prompt.dialog}
    </>
  );
}
