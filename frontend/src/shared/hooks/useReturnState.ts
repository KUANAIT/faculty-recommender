import { useMemo } from "react";
import { useLocation } from "react-router";

/** Location state that tells a detail page which list, with which filters, it was opened from. */
export interface ReturnState {
  from?: string;
}

export function useReturnState(): ReturnState {
  const { pathname, search } = useLocation();
  return useMemo(() => ({ from: pathname + search }), [pathname, search]);
}
