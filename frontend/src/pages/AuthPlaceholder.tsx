import { Link } from "react-router";

import { Logo } from "../components/Logo";

/** Temporary sign-in screen until M2 adds Firebase Authentication. */
export function AuthPlaceholderPage({ mode }: { mode: "login" | "register" }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm text-center animate-fade-up">
        <Logo className="justify-center" />
        <h1 className="mt-8 text-2xl font-extrabold tracking-tight">
          {mode === "login" ? "Sign in" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-muted">
          Firebase sign-in and registration are added in milestone M2.
        </p>
        <Link to="/" className="mt-6 inline-block text-sm font-semibold text-brand-700 hover:underline">
          Back to the app layout
        </Link>
      </div>
    </div>
  );
}
