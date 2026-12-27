import type { FormEvent } from "react";
import { ChevronLeft, ChevronRight, LoaderCircle, Search, SlidersHorizontal } from "lucide-react";
import { CATEGORIES, ITEM_TYPES, KPI_OPTIONS, QUARTILES } from "@/shared/constants";
import type { AsyncSliceState, Item, ItemSearchParams, PagedResult } from "@/shared/types";
import {
  AsyncStateBoundary,
  Button,
  Card,
  Input,
  PageHeader,
  Select,
} from "@/shared/ui";
import { CatalogGrid } from "./CatalogGrid";

export interface CatalogViewProps {
  searchState: AsyncSliceState<PagedResult<Item>>;
  filters: ItemSearchParams;
  draftQuery: string;
  onDraftChange: (value: string) => void;
  onUpdateFilters: (patch: Partial<ItemSearchParams>) => void;
  onSubmitSearch: () => void;
  onRetry: () => void;
}

/**
 * Pure presenter for the searchable/filterable opportunity catalog.
 */
export function CatalogView({
  searchState,
  filters,
  draftQuery,
  onDraftChange,
  onUpdateFilters,
  onSubmitSearch,
  onRetry,
}: CatalogViewProps) {
  const result = searchState.data;
  const pages = result.totalPages || Math.max(1, Math.ceil(result.total / result.pageSize));

  const page = filters.page ?? 1;
  const loading = searchState.status === "loading";
  const refreshing = loading && result.items.length > 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmitSearch();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Opportunity library"
        title="Catalog"
        description="Search and filter academic opportunities across journals, grants, courses, and conferences."
      />
      <Card className="mb-6 p-4">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            {loading ? (
              <LoaderCircle className="absolute left-3.5 top-3.5 size-4 animate-spin text-teal-700" />
            ) : (
              <Search className="absolute left-3.5 top-3.5 size-4 text-slate-400" />
            )}
            <Input
              className="pl-10"
              aria-label="Search the catalog"
              maxLength={200}
              placeholder="Search by title, category, or keyword…"
              value={draftQuery}
              onChange={(e) => onDraftChange(e.target.value)}
            />
          </div>
          <div className="flex gap-2 overflow-x-auto">
            <Select
              value={filters.type || ""}
              onChange={(e) =>
                onUpdateFilters({
                  type: (e.target.value as ItemSearchParams["type"]) || undefined,
                })
              }
            >
              <option value="">All types</option>
              {ITEM_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <Select
              value={filters.category || ""}
              onChange={(e) => onUpdateFilters({ category: e.target.value || undefined })}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
            <Select
              value={filters.kpi || ""}
              onChange={(e) => onUpdateFilters({ kpi: e.target.value || undefined })}
            >
              <option value="">All KPIs</option>
              {KPI_OPTIONS.map((kpi) => (
                <option key={kpi.value} value={kpi.value}>
                  {kpi.label}
                </option>
              ))}
            </Select>
            <Select
              value={filters.quartile || ""}
              onChange={(e) => onUpdateFilters({ quartile: e.target.value })}
            >
              <option value="">Any quartile</option>
              {QUARTILES.map((quartile) => (
                <option key={quartile}>{quartile}</option>
              ))}
            </Select>
            <Select
              value={filters.sort || filters.sortBy || "relevance"}
              onChange={(e) =>
                onUpdateFilters({
                  sort: e.target.value as ItemSearchParams["sort"],
                  sortBy: e.target.value,
                })
              }
            >
              <option value="relevance">Relevance</option>
              <option value="deadline">Deadline</option>
              <option value="rating">Top rated</option>
              <option value="popularity">Popularity</option>
              <option value="newest">Newest</option>
            </Select>
            <Button type="submit">
              <SlidersHorizontal className="size-4" />
              Search
            </Button>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={Boolean(filters.openOnly)}
              onChange={(e) =>
                onUpdateFilters({ openOnly: e.target.checked ? true : undefined })
              }
              className="size-4 rounded border-slate-300 accent-teal-600"
            />
            <span>Open deadlines only</span>
            <span className="text-slate-400">(upcoming or rolling)</span>
          </label>
        </div>
      </Card>

      {(searchState.status === "succeeded" || refreshing) && (
        <p role="status" className="mb-4 text-sm text-slate-500">
          <strong className="text-slate-800">{result.total}</strong> opportunities found
        </p>
      )}

      <AsyncStateBoundary
        status={searchState.status}
        refreshing={refreshing}
        error={searchState.error}
        onRetry={onRetry}
        isEmpty={result.items.length === 0}
        emptyTitle="No catalog items found"
        emptyDescription="Clear some filters or search for a broader term."
      >
        <CatalogGrid items={result.items} />
        {pages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <Button
              variant="secondary"
              disabled={page <= 1}
              onClick={() => onUpdateFilters({ page: page - 1 })}
            >
              <ChevronLeft className="size-4" />
              Previous
            </Button>
            <span className="text-sm text-slate-500">
              Page <strong>{page}</strong> of {pages}
            </span>
            <Button
              variant="secondary"
              disabled={page >= pages}
              onClick={() => onUpdateFilters({ page: page + 1 })}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </AsyncStateBoundary>
    </div>
  );
}
