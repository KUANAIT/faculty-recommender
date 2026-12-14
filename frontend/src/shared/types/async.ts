export type RequestStatus = "idle" | "loading" | "succeeded" | "failed";

/**
 * Predictable state envelope for asynchronous resources stored in Redux slices.
 */
export interface AsyncSliceState<T> {
  data: T;
  status: RequestStatus;
  error: string | null;
  lastUpdated: number | null;
}

export function createAsyncState<T>(initialData: T): AsyncSliceState<T> {
  return {
    data: initialData,
    status: "idle",
    error: null,
    lastUpdated: null,
  };
}
