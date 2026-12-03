/**
 * Barcode entry + Open Food Facts lookup for the Add Food form.
 * The lookup goes through the FastAPI backend (GET /api/products/barcode/{code});
 * the browser never calls Open Food Facts directly.
 */
import { CircleCheck, PackageSearch, RotateCw, ScanBarcode, Search, WifiOff } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { ApiError } from "../../lib/api";
import { api } from "../../lib/endpoints";
import type { ProductLookup } from "../../types/api";
import { Button } from "../ui/Button";
import { InputField } from "../ui/Field";
import { Spinner } from "../ui/States";

const BarcodeScanner = lazy(() => import("../../features/scanner/BarcodeScanner"));
const BARCODE_PATTERN = /^\d{6,14}$/;

type LookupState =
  | { kind: "idle" }
  | { kind: "loading"; code: string }
  | { kind: "found"; product: ProductLookup; filled: string[] }
  | { kind: "not-found"; code: string }
  | { kind: "error"; code: string; message: string };

interface BarcodeLookupProps {
  barcode: string;
  error?: string;
  onBarcodeChange: (value: string) => void;
  /** Apply the product to the form; returns the labels of the fields it filled. */
  onProduct: (product: ProductLookup) => string[];
}

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

export function BarcodeLookup({ barcode, error, onBarcodeChange, onProduct }: BarcodeLookupProps) {
  const [state, setState] = useState<LookupState>({ kind: "idle" });
  const [scannerOpen, setScannerOpen] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function lookup(raw: string) {
    const code = raw.replace(/\s+/g, "");
    if (!BARCODE_PATTERN.test(code)) {
      setInputError("A barcode has 6 to 14 digits.");
      return;
    }
    setInputError(null);
    onBarcodeChange(code);
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    setState({ kind: "loading", code });
    try {
      const product = await api.lookupBarcode(code, { signal: c.signal });
      if (c.signal.aborted) return;
      setState({ kind: "found", product, filled: onProduct(product) });
    } catch (err) {
      if (c.signal.aborted) return;
      if (err instanceof ApiError && err.status === 404) setState({ kind: "not-found", code });
      else
        setState({
          kind: "error",
          code,
          message: err instanceof ApiError ? err.message : "Product lookup failed. You can enter the details manually.",
        });
    }
  }

  return (
    <div className="rounded-2xl bg-brand-50/60 p-4 ring-1 ring-inset ring-brand-100">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 ring-1 ring-brand-100">
          <ScanBarcode className="size-4" aria-hidden />
        </span>
        <div>
          <p className="font-semibold">Have the barcode?</p>
          <p className="text-sm text-muted">Scan or type it to fill in details from Open Food Facts. It's optional.</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-start gap-2">
        <InputField
          label={<span className="sr-only">Barcode</span>}
          className="min-w-[12rem] flex-1 space-y-0 [&>label]:sr-only"
          name="barcode"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Barcode, e.g. 3017620422003"
          value={barcode}
          onChange={(e) => {
            onBarcodeChange(e.target.value);
            setInputError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // don't submit the whole form
              void lookup(barcode);
            }
          }}
          error={inputError ?? error}
        />
        <Button variant="secondary" icon={Search} loading={state.kind === "loading"} onClick={() => void lookup(barcode)}>
          Look up
        </Button>
        <Button icon={ScanBarcode} onClick={() => setScannerOpen(true)}>
          Scan
        </Button>
      </div>

      <div aria-live="polite">
        {state.kind === "loading" && (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted" data-testid="lookup-result" data-status="loading">
            <Spinner /> Looking up {state.code}…
          </p>
        )}
        {state.kind === "found" && (
          <div className="mt-3 flex gap-3 rounded-xl bg-white p-3 ring-1 ring-line animate-fade-in" data-testid="lookup-result" data-status="found">
            {state.product.image_url ? (
              <img src={state.product.image_url} alt="" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-lg bg-white object-contain ring-1 ring-line" />
            ) : (
              <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-400 ring-1 ring-line">
                <PackageSearch className="size-6" aria-hidden />
              </span>
            )}
            <div className="min-w-0 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                <CircleCheck className="size-3.5" aria-hidden /> Found on {state.product.source}
              </p>
              <p className="truncate font-bold">{state.product.name ?? "Unnamed product"}</p>
              <p className="truncate text-xs text-muted">
                {[state.product.brand, state.product.quantity_text].filter(Boolean).join(" · ") || `Barcode ${state.product.barcode}`}
              </p>
              <p className="mt-1.5 text-xs text-ink-soft" data-testid="lookup-filled">
                {state.filled.length > 0
                  ? `Filled in: ${joinLabels(state.filled)}.`
                  : "Nothing was changed: your own entries were kept."}{" "}
                Add the date and price from the pack. Open Food Facts doesn't have them.
              </p>
            </div>
          </div>
        )}
        {state.kind === "not-found" && (
          <p className="mt-3 rounded-xl bg-white px-3.5 py-3 text-sm text-ink-soft ring-1 ring-line" data-testid="lookup-result" data-status="not-found">
            <span className="font-semibold">No match for {state.code} on Open Food Facts.</span> Enter the details yourself; the barcode is saved with the item.
          </p>
        )}
        {state.kind === "error" && (
          <div className="mt-3 flex items-center gap-3 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-950 ring-1 ring-inset ring-amber-200" data-testid="lookup-result" data-status="error">
            <WifiOff className="size-4 shrink-0 text-amber-600" aria-hidden />
            <span className="flex-1">{state.message}</span>
            <Button size="sm" variant="secondary" icon={RotateCw} onClick={() => void lookup(state.code)}>
              Retry
            </Button>
          </div>
        )}
      </div>

      {scannerOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 grid place-items-center bg-ink/30">
              <Spinner label="Opening the scanner" />
            </div>
          }
        >
          <BarcodeScanner
            open
            onClose={() => setScannerOpen(false)}
            onDetected={(code) => {
              setScannerOpen(false);
              void lookup(code);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
