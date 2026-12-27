import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { useDebouncedSearch } from "@/shared/hooks";
import { CATEGORIES, ITEM_TYPES, KPI_OPTIONS, QUARTILES } from "@/shared/constants";
import type { ItemSearchParams, ItemSortBy } from "@/shared/types";
import { readOption, readPage, toSearchParams } from "@/shared/utils";

const DEFAULT_PAGE_SIZE = 12;
const SORTS: readonly ItemSortBy[] = ["relevance", "deadline", "rating", "popularity", "newest"];

function parseFilters(searchParams: URLSearchParams): ItemSearchParams {
  return {
    q: searchParams.get("q") || "",
    kpi: readOption(searchParams, "kpi", KPI_OPTIONS.map((kpi) => kpi.value)) ?? "",
    type: readOption(searchParams, "type", ITEM_TYPES.map((type) => type.value)),
    category: readOption<string>(searchParams, "category", CATEGORIES) ?? "",
    quartile: readOption<string>(searchParams, "quartile", QUARTILES) ?? "",
    openOnly: searchParams.get("openOnly") === "true" ? true : undefined,
    sort: readOption(searchParams, "sort", SORTS) ?? "relevance",
    page: readPage(searchParams),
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
      const { q, kpi, type, category, quartile, openOnly, sort, page = 1 } = {
        ...filters,
        page: undefined,
        ...patch,
      };
      const next = toSearchParams({
        q,
        kpi,
        type,
        category,
        quartile,
        openOnly,
        sort: sort === "relevance" ? undefined : sort,
        page: page > 1 ? page : undefined,
      });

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
