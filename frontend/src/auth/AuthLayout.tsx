import { BellRing, ChartColumn, ListOrdered } from "lucide-react";
import type { ReactNode } from "react";

import { Logo } from "../components/Logo";

const FEATURES = [
  { icon: ListOrdered, title: "Eat First", text: "See which food needs to be eaten first, and why." },
  { icon: BellRing, title: "Timely reminders", text: "Get a nudge before use-by and best-before dates." },
  { icon: ChartColumn, title: "Your impact", text: "Track the food and money you save." },
];

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_-10%_-10%,rgb(70_198_127/0.45),transparent_60%),radial-gradient(40rem_30rem_at_110%_110%,rgb(5_40_23/0.6),transparent_60%)]"
        />
        <div aria-hidden className="pointer-events-none absolute -right-24 top-1/3 size-80 rounded-full border border-white/10" />
        <div aria-hidden className="pointer-events-none absolute -right-8 top-[42%] size-48 rounded-full border border-white/10" />

        <Logo tone="light" className="relative" />

        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Don't waste it.
            <br />
            <span className="text-brand-200">Use it before it's gone.</span>
          </h2>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-5 text-brand-100" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-brand-100/80">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-brand-100/70">Built for GenHacks 2026 · Less food waste, one fridge at a time.</p>
      </aside>

      <main className="flex min-h-dvh items-center justify-center px-4 py-10 sm:px-6 lg:min-h-0">
        <div className="w-full max-w-sm animate-fade-up">
          <Logo className="mb-10 lg:hidden" />
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{title}</h1>
          <p className="mt-2 text-[0.9375rem] text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
