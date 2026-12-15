import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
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
 * Synchronizes catalog search/filter controls with URL query parameters.
 */
export function useCatalogFilters() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const [draftQuery, setDraftQuery] = useState(filters.q || "");

  useEffect(() => {
    setDraftQuery(filters.q || "");
  }, [filters.q]);

  const updateFilters = useCallback(
    (patch: Partial<ItemSearchParams>) => {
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

      setSearchParams(next);
    },
    [filters, setSearchParams],
  );

  const submitSearch = useCallback(() => {
    updateFilters({ q: draftQuery.trim() });
  }, [draftQuery, updateFilters]);

  const resetFilters = useCallback(() => {
    setDraftQuery("");
    setSearchParams(new URLSearchParams());
  }, [setSearchParams]);

  return {
    filters,
    draftQuery,
    setDraftQuery,
    updateFilters,
    submitSearch,
    resetFilters,
  };
}
