import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "../../lib/cn";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** When false, Escape / backdrop / X do nothing (e.g. while an action is running). */
  dismissible?: boolean;
}

/**
 * Accessible modal built on the native <dialog> element (focus trapping,
 * Escape and the backdrop come from the browser).
 * Appears as a bottom sheet on phones and a centred card on larger screens.
 *
 * The native dialog is closed *synchronously* when dismissed. Waiting for React
 * to re-render left it modal for a moment, during which the rest of the page
 * could not receive focus and keystrokes were lost.
 */
export function Dialog({ open, onClose, title, description, children, footer, className, dismissible = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Never leave a modal dialog behind if this component unmounts while open.
  useEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  function dismiss() {
    if (!dismissible) return;
    if (ref.current?.open) ref.current.close();
    onClose();
  }

  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault(); // Escape: handled by dismiss()
        dismiss();
      }}
      onClick={(event) => {
        if (event.target === ref.current) dismiss(); // click on backdrop
      }}
      className={cn(
        "m-0 mt-auto w-full max-w-none rounded-t-3xl bg-surface p-0 text-ink shadow-lift",
        "sm:m-auto sm:max-w-md sm:rounded-3xl",
        "open:animate-pop-in",
        className,
      )}
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={dismiss}
            disabled={!dismissible}
            className="-m-1.5 rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink disabled:opacity-40"
            aria-label="Close"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </dialog>
  );
}
