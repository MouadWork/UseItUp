import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

import { ApiError } from "../lib/api";

export interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** Load again (keeps showing the old data while refreshing). */
  reload: () => void;
  /** Replace data locally, e.g. after a successful mutation. */
  setData: (updater: T | ((previous: T | null) => T)) => void;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, "unexpected_error", "Something went wrong. Please try again.");
}

/**
 * Load data from the API with loading/error state. Requests are aborted when
 * the component unmounts or the dependencies change.
 */
export function useApi<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
  options: { enabled?: boolean } = {},
): ApiState<T> {
  const enabled = options.enabled ?? true;
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    loaderRef
      .current(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setDataState(result);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(toApiError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, nonce, ...deps]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((updater: T | ((previous: T | null) => T)) => {
    setDataState((previous) =>
      typeof updater === "function" ? (updater as (p: T | null) => T)(previous) : updater,
    );
  }, []);

  return { data, error, loading, reload, setData };
}
