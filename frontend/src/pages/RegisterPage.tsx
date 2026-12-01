import { ArrowRight, Globe2, Mail, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";

import { AuthLayout } from "../auth/AuthLayout";
import { useAuth } from "../auth/AuthProvider";
import { authErrorMessage, firebaseErrorCode } from "../auth/authErrors";
import { PasswordField } from "../auth/PasswordField";
import { Button } from "../components/ui/Button";
import { InputField } from "../components/ui/Field";
import { Alert } from "../components/ui/States";
import { useToast } from "../components/ui/Toast";
import { getBrowserTimeZone } from "../lib/timezone";

const MIN_PASSWORD = 8;
const NAME_MAX = 80; // matches the backend profile schema
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrors = Partial<Record<"name" | "email" | "password", string>>;

function validate(name: string, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim()) errors.name = "Please enter your name.";
  else if (name.trim().length > NAME_MAX) errors.name = `Please use at most ${NAME_MAX} characters.`;
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = "Please enter a valid email address.";
  if (password.length < MIN_PASSWORD) errors.password = `Use at least ${MIN_PASSWORD} characters.`;
  return errors;
}

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const timeZone = getBrowserTimeZone();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const errors = validate(name, email, password);
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const warning = await register({ name, email, password });
      if (warning) toast.error(warning);
      else toast.success(`Welcome to UseItUp, ${name.trim()}!`);
    } catch (err) {
      const code = firebaseErrorCode(err);
      if (code === "auth/email-already-in-use" || code === "auth/invalid-email") {
        setFieldErrors({ email: authErrorMessage(err) });
      } else if (code === "auth/weak-password" || code === "auth/password-does-not-meet-requirements") {
        setFieldErrors({ password: authErrorMessage(err) });
      } else {
        setError(authErrorMessage(err));
      }
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start tracking your food in under a minute.">
      {error && (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      )}
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <InputField
          label="Your name"
          name="name"
          autoComplete="name"
          leading={<UserRound className="size-4" aria-hidden />}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={fieldErrors.name}
          maxLength={NAME_MAX}
          required
        />
        <InputField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          leading={<Mail className="size-4" aria-hidden />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          error={fieldErrors.email}
          required
        />
        <PasswordField
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={`At least ${MIN_PASSWORD} characters.`}
          error={fieldErrors.password}
          required
        />
        <p className="flex items-start gap-2 rounded-xl bg-brand-50/70 px-3.5 py-2.5 text-xs text-brand-900 ring-1 ring-brand-100">
          <Globe2 className="mt-px size-4 shrink-0 text-brand-600" aria-hidden />
          <span>
            {timeZone ? (
              <>
                Expiry dates will follow your time zone, <strong className="font-semibold">{timeZone}</strong>. You can
                change it later in settings.
              </>
            ) : (
              <>We couldn't detect your time zone, so UTC will be used. You can change it later in settings.</>
            )}
          </span>
        </p>
        <Button type="submit" size="lg" fullWidth loading={submitting} iconRight={ArrowRight}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link to="/login" state={location.state} className="font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
