export type RequestStatus = "idle" | "loading" | "succeeded" | "failed";

/**
 * Predictable state envelope for asynchronous resources stored in Redux slices.
 */
export interface AsyncSliceState<T> {
  data: T;
  status: RequestStatus;
  error: string | null;
  lastUpdated: number | null;
  /**
   * requestId of the latest in-flight thunk for this resource. Responses that
   * carry a different requestId are stale (superseded) and must be ignored.
   */
  requestId: string | null;
}

export function createAsyncState<T>(initialData: T): AsyncSliceState<T> {
  return {
    data: initialData,
    status: "idle",
    error: null,
    lastUpdated: null,
    requestId: null,
  };
}

interface ThunkMeta {
  meta: { requestId: string };
}

/**
 * Latest-request-wins helpers. Use them for resources whose thunk arguments
 * change while a request is in flight (filters, pagination, route params, year).
 * Without the guard a slow response for old arguments can overwrite a newer one.
 */
export function beginRequest<T>(slot: AsyncSliceState<T>, action: ThunkMeta): void {
  slot.status = "loading";
  slot.error = null;
  slot.requestId = action.meta.requestId;
}

export function isLatestRequest<T>(slot: AsyncSliceState<T>, action: ThunkMeta): boolean {
  return slot.requestId === action.meta.requestId;
}

export function resolveRequest<T>(slot: AsyncSliceState<T>, data: T): void {
  slot.data = data;
  slot.status = "succeeded";
  slot.lastUpdated = Date.now();
  slot.requestId = null;
}

export function rejectRequest<T>(slot: AsyncSliceState<T>, error: string): void {
  slot.status = "failed";
  slot.error = error;
  slot.requestId = null;
}
