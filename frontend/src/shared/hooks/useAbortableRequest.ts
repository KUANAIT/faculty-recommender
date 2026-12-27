import { useCallback, useEffect, useRef } from "react";

/**
 * Ties a request to the component that needs it: starts on mount and whenever `request` changes,
 * aborts the previous one, and aborts on unmount (route left). Returns a function for "Try again".
 * `request` must be a stable useCallback that dispatches a thunk and returns its promise.
 */
export function useAbortableRequest(request: () => { abort: () => void }): () => void {
  const active = useRef<{ abort: () => void } | null>(null);

  const run = useCallback(() => {
    active.current?.abort();
    active.current = request();
  }, [request]);

  useEffect(() => {
    run();
    return () => active.current?.abort();
  }, [run]);

  return run;
}
