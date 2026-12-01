import { Settings2 } from "lucide-react";

import { Logo } from "../components/Logo";

/** Shown instead of the app when frontend/.env is incomplete (no values are displayed). */
export function ConfigErrorScreen({ missing }: { missing: string[] }) {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-card ring-1 ring-line">
        <Logo />
        <div className="mt-6 flex items-center gap-2 text-amber-700">
          <Settings2 className="size-5" aria-hidden />
          <h1 className="text-lg font-bold">Configuration needed</h1>
        </div>
        <p className="mt-2 text-sm text-muted">
          These settings are missing from <code className="font-semibold">frontend/.env</code>. Copy{" "}
          <code className="font-semibold">frontend/.env.example</code>, fill in your Firebase Web App config,
          then restart the dev server.
        </p>
        <ul className="mt-4 space-y-1 rounded-xl bg-slate-50 p-4 font-mono text-sm text-ink-soft">
          {missing.map((key) => (
            <li key={key}>{key}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
