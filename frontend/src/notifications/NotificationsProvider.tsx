/**
 * Shares the unread reminder count (nav badges) across the app.
 *
 * The count always comes from the backend: GET /api/notifications returns
 * `unread_count` (and synchronises reminders, which is safe to repeat), and
 * GET /api/dashboard/summary returns `unread_notifications`. Pages that load
 * either one report the value here; actions that change food call refresh().
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api } from "../lib/endpoints";

interface NotificationsContextValue {
  unread: number;
  /** Report a fresh count from an API response. */
  setUnread: (count: number) => void;
  /** Ask the backend again (after consume/waste/delete/edit, or when the tab regains focus). */
  refresh: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [unread, setUnreadState] = useState(0);
  const inFlight = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    api
      .notifications({ signal: controller.signal })
      .then((list) => {
        if (!controller.signal.aborted) setUnreadState(list.unread_count);
      })
      .catch(() => {
        // Keep the last known count; the badge is not worth an error message.
      });
  }, []);

  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      inFlight.current?.abort();
    };
  }, [refresh]);

  const setUnread = useCallback((count: number) => {
    inFlight.current?.abort(); // a page just delivered a fresher value
    setUnreadState(count);
  }, []);

  const value = useMemo(() => ({ unread, setUnread, refresh }), [unread, setUnread, refresh]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error("useNotifications must be used inside <NotificationsProvider>");
  return ctx;
}
