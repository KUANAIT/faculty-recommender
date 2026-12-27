import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { useDebouncedSearch } from "@/shared/hooks";
import type { ItemSearchParams, ItemSortBy, ItemType } from "@/shared/types";

const DEFAULT_PAGE_SIZE = 12;

function parseFilters(searchParams: URLSearchParams): ItemSearchParams {
  const pageRaw = Number(searchParams.get("page") || "1");
  return {
    q: searchParams.get("q") || "",
    kpi: searchParams.get("kpi") || "",
    type: (searchParams.get("type") as ItemType) || undefined,
    category: searchParams.get("category") || "",
    quartile: searchParams.get("quartile") || "",
    openOnly: searchParams.get("openOnly") === "true" ? true : undefined,
    sort: (searchParams.get("sort") as ItemSortBy) || "relevance",
    page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

/**
 * Synchronizes catalog search/filter controls with URL query parameters. The URL is the single
 * source of truth: typing changes it after a pause, and every change of it starts one request.
 */
export function useCatalogFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);

  const writeFilters = useCallback(
    (patch: Partial<ItemSearchParams>, options?: { replace: boolean }) => {
      const merged: ItemSearchParams = {
        ...filters,
        ...patch,
        page: patch.page ?? 1,
      };

      const next = new URLSearchParams();
      if (merged.q) next.set("q", merged.q);
      if (merged.kpi) next.set("kpi", merged.kpi);
      if (merged.type) next.set("type", merged.type);
      if (merged.category) next.set("category", merged.category);
      if (merged.quartile) next.set("quartile", merged.quartile);
      if (merged.openOnly) next.set("openOnly", "true");
      if (merged.sort && merged.sort !== "relevance") next.set("sort", merged.sort);
      if (merged.page && merged.page > 1) next.set("page", String(merged.page));

      setSearchParams(next, options);
    },
    [filters, setSearchParams],
  );

  // Replacing the history entry keeps Back useful: it leaves the search instead of replaying it.
  const {
    draft: draftQuery,
    setDraft: setDraftQuery,
    submit: submitSearch,
  } = useDebouncedSearch(
    filters.q || "",
    useCallback((q: string) => writeFilters({ q }, { replace: true }), [writeFilters]),
  );

  // A filter changed before the pause ends takes the typed text along: one request, not two.
  const updateFilters = useCallback(
    (patch: Partial<ItemSearchParams>) => writeFilters({ q: draftQuery.trim(), ...patch }),
    [draftQuery, writeFilters],
  );

  return {
    filters,
    draftQuery,
    setDraftQuery,
    updateFilters,
    submitSearch,
  };
}
