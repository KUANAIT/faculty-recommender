/** Reads a query-string value; anything outside the allowed list counts as absent. */
export function readOption<T extends string>(
  params: URLSearchParams,
  name: string,
  allowed: readonly T[],
): T | undefined {
  const value = params.get(name);
  return allowed.find((option) => option === value);
}

export function readPage(params: URLSearchParams): number {
  const page = Number(params.get("page"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** Builds a query string without empty values, so default filters leave a clean URL. */
export function toSearchParams(
  values: Record<string, string | number | boolean | undefined>,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== "" && value !== false) params.set(name, String(value));
  }
  return params;
}
