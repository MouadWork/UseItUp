import { useRef } from "react";
import { useBlocker } from "react-router";

import { ConfirmDialog } from "../components/ui/ConfirmDialog";

/**
 * Asks before leaving a page with unsaved form changes.
 * Call `allowNextNavigation()` right before navigating away after a successful save.
 */
export function useUnsavedChangesPrompt(dirty: boolean) {
  const allow = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !allow.current && currentLocation.pathname !== nextLocation.pathname,
  );

  const dialog =
    blocker.state === "blocked" ? (
      <ConfirmDialog
        open
        title="Leave without saving?"
        description="Your changes to this item will be lost."
        confirmLabel="Leave"
        tone="danger-soft"
        onConfirm={() => blocker.proceed()}
        onCancel={() => blocker.reset()}
      />
    ) : null;

  return {
    dialog,
    allowNextNavigation: () => {
      allow.current = true;
    },
  };
}
