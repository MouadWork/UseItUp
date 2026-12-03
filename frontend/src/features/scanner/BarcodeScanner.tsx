/**
 * Camera barcode scanner (EAN-13, EAN-8, UPC-A, UPC-E) using @zxing/browser.
 *
 * Loaded on demand (React.lazy), so the ZXing library is only downloaded when
 * the user opens the scanner. Typing the barcode is always available as a
 * fallback (no camera, permission denied, insecure origin, ...).
 */
import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { CameraOff, Keyboard, ScanBarcode, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { InputField } from "../../components/ui/Field";
import { Alert, Spinner } from "../../components/ui/States";

export const BARCODE_PATTERN = /^\d{6,14}$/; // same rule as the backend

type CameraProblem = "insecure" | "unsupported" | "permission" | "no-camera" | "busy" | "generic";

const PROBLEMS: Record<CameraProblem, { title: string; text: string }> = {
  insecure: {
    title: "Camera needs a secure connection",
    text: "Browsers only allow the camera on HTTPS pages. Open UseItUp over HTTPS (npm run dev:https), or type the barcode below.",
  },
  unsupported: {
    title: "This browser can't use the camera",
    text: "Type the barcode below instead.",
  },
  permission: {
    title: "Camera access was blocked",
    text: "Allow camera access for this site in your browser settings and try again, or type the barcode below.",
  },
  "no-camera": {
    title: "No camera found",
    text: "This device doesn't seem to have a camera. Type the barcode below instead.",
  },
  busy: {
    title: "The camera is busy",
    text: "Another app may be using it. Close that app and try again, or type the barcode below.",
  },
  generic: {
    title: "Couldn't start the camera",
    text: "Try again, or type the barcode below.",
  },
};

function classify(error: unknown): CameraProblem {
  const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : "";
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "permission";
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return "no-camera";
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") return "busy";
  return "generic";
}

const HINTS = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
]);

interface BarcodeScannerProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export default function BarcodeScanner({ open, onClose, onDetected }: BarcodeScannerProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [starting, setStarting] = useState(true);
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let controls: IScannerControls | null = null;
    setStarting(true);
    setProblem(null);
    setNotice(null);

    if (!window.isSecureContext) {
      setProblem("insecure");
      setStarting(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setProblem("unsupported");
      setStarting(false);
      return;
    }

    // A fresh <video> per attempt: if an earlier attempt finishes starting after it
    // was cancelled (e.g. React StrictMode or a quick close/reopen), its stop()
    // only clears its own element instead of blanking the live preview.
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.className = "size-full object-cover";
    video.setAttribute("aria-label", "Camera preview");
    video.dataset.testid = "scanner-video";
    previewRef.current?.appendChild(video);

    const reader = new BrowserMultiFormatReader(HINTS as Map<DecodeHintType, never>, { delayBetweenScanAttempts: 150 });
    reader
      .decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        video,
        (result, _error, ctrl) => {
          if (!result || cancelled) return; // no code in this frame yet
          const text = result.getText().trim();
          if (BARCODE_PATTERN.test(text)) {
            cancelled = true;
            ctrl.stop();
            onDetectedRef.current(text);
          } else {
            setNotice("That code isn't a product barcode. Try the barcode on the pack.");
          }
        },
      )
      .then((c) => {
        controls = c;
        if (cancelled) c.stop();
        else setStarting(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setProblem(classify(error));
        setStarting(false);
      });

    return () => {
      cancelled = true;
      controls?.stop();
      video.remove();
    };
  }, [open, attempt]);

  // Not a <form>: the scanner is rendered inside the Add Food form, and a nested
  // form's submit event would bubble up and submit the food form as well.
  function submitManual() {
    const code = manual.replace(/\s+/g, "");
    if (!BARCODE_PATTERN.test(code)) {
      setManualError("A barcode has 6 to 14 digits.");
      return;
    }
    onDetected(code);
  }

  const info = problem ? PROBLEMS[problem] : null;

  return (
    <Dialog open={open} onClose={onClose} title="Scan a barcode" description="We'll look the product up on Open Food Facts." className="sm:max-w-lg">
      <div className="space-y-4">
        {info && (
          <div className="flex flex-col items-center rounded-2xl bg-slate-50 px-5 py-6 text-center ring-1 ring-inset ring-line" data-testid="camera-problem" data-problem={problem}>
            <span className="grid size-12 place-items-center rounded-2xl bg-white text-slate-500 ring-1 ring-line">
              <CameraOff className="size-5" aria-hidden />
            </span>
            <p className="mt-3 font-semibold">{info.title}</p>
            <p className="mt-1 text-sm text-muted">{info.text}</p>
            {problem !== "insecure" && problem !== "unsupported" && problem !== "no-camera" && (
              <Button variant="secondary" size="sm" className="mt-4" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            )}
          </div>
        )}
        {/* Always mounted so the per-attempt <video> has somewhere to go; hidden while a problem is shown. */}
        <div className={info ? "hidden" : "relative overflow-hidden rounded-2xl bg-ink"} style={{ aspectRatio: "4 / 3" }}>
            {/* The <video> element is created per scan attempt (see the effect above). */}
            <div ref={previewRef} className="absolute inset-0" />
            <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="relative h-[38%] w-[78%] rounded-xl ring-2 ring-white/90 shadow-[0_0_0_999px_rgb(0_0_0/0.35)]">
                <span className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse rounded-full bg-brand-400 shadow-[0_0_12px_rgb(70_198_127)]" />
              </div>
            </div>
            <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-4 pb-3 pt-8 text-center text-sm font-medium text-white">
              {starting ? (
                <span className="inline-flex items-center gap-2"><Spinner className="[&_svg]:text-white" /> Starting the camera…</span>
              ) : (
                <span className="inline-flex items-center gap-2"><ScanBarcode className="size-4" aria-hidden /> Point the camera at the barcode</span>
              )}
            </p>
        </div>

        {notice && !info && <Alert tone="warning">{notice}</Alert>}

        <div role="group" aria-label="Type the barcode" className="rounded-2xl bg-white p-4 ring-1 ring-line">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-soft">
            <Keyboard className="size-4 text-muted" aria-hidden /> Or type the barcode
          </p>
          <div className="flex items-start gap-2">
            <InputField
              label={<span className="sr-only">Barcode number</span>}
              className="flex-1 space-y-0 [&>label]:sr-only"
              name="manual_barcode"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 3017620422003"
              value={manual}
              onChange={(e) => {
                setManual(e.target.value);
                setManualError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault(); // never submit the surrounding Add Food form
                  submitManual();
                }
              }}
              error={manualError}
            />
            <Button type="button" icon={Search} onClick={submitManual}>Look up</Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
