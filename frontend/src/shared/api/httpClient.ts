import type { ApiErrorBody } from "@/shared/types";

export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const TOKEN_KEY = "faculty-recommender-token";

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string[]>;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || "Something went wrong");
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = body.errors || {};
  }
}

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string): void => localStorage.setItem(TOKEN_KEY, token),
  clear: (): void => localStorage.removeItem(TOKEN_KEY),
};

export function buildQuery(params: object): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

/** Options every read method of a service accepts; aborting the signal cancels the HTTP request. */
export interface RequestOptions {
  signal?: AbortSignal;
}

export interface HttpClient {
  request<T>(path: string, options?: RequestInit): Promise<T>;
}

export interface HttpClientConfig {
  baseUrl?: string;
  getToken?: () => string | null;
  onUnauthorized?: () => void;
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Registers the application-level handler invoked on HTTP 401 responses.
 */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function createHttpClient(config: HttpClientConfig = {}): HttpClient {
  const baseUrl = (config.baseUrl ?? API_URL).replace(/\/$/, "");
  const getToken = config.getToken ?? tokenStore.get;

  return {
    async request<T>(path: string, options: RequestInit = {}): Promise<T> {
      const token = getToken();
      let response: Response;
      try {
        response = await fetch(`${baseUrl}${path}`, {
          ...options,
          headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...options.headers,
          },
        });
      } catch (error) {
        if (options.signal?.aborted) throw error;
        throw new ApiError(0, {
          message: "Cannot reach the server. Check your connection and try again.",
        });
      }

      if (response.status === 401) {
        tokenStore.clear();
        (config.onUnauthorized ?? unauthorizedHandler)?.();
      }

      if (!response.ok) {
        let body: ApiErrorBody = {
          message:
            response.status === 403
              ? "You do not have permission to perform this action."
              : response.status >= 502 && response.status <= 504
                ? "The server is not available right now. Try again in a moment."
                : `Request failed (${response.status})`,
        };
        try {
          body = await response.json();
        } catch {
          /* preserve fallback message */
        }
        throw new ApiError(response.status, body);
      }

      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    },
  };
}

export const httpClient = createHttpClient();
