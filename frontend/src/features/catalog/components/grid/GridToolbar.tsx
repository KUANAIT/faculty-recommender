import { Search, Trash2, X } from "lucide-react";
import { ITEM_TYPES } from "@/shared/constants";
import type { ItemType } from "@/shared/types";
import { Button, Input, Select } from "@/shared/ui";
import { formatCurrency, formatNumber } from "@/shared/utils";
import type { GridFilters, GridSummary } from "./gridModel";

export interface GridToolbarProps {
  filters: GridFilters;
  summary: GridSummary;
  total: number;
  selectedCount: number;
  onQueryChange: (query: string) => void;
  onTypeChange: (type: ItemType | "all") => void;
  onOpenOnlyChange: (openOnly: boolean) => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

/** Search, filters, summary figures and bulk actions above the catalog grid. */
export function GridToolbar({
  filters,
  summary,
  total,
  selectedCount,
  onQueryChange,
  onTypeChange,
  onOpenOnlyChange,
  onClearSelection,
  onDeleteSelected,
}: GridToolbarProps) {
  const stats = [
    { label: "Shown", value: `${formatNumber(summary.shown)} / ${formatNumber(total)}` },
    { label: "Open", value: formatNumber(summary.open) },
    { label: "Rolling", value: formatNumber(summary.rolling) },
    { label: "Grant funding", value: formatCurrency(summary.totalFunding) },
    { label: "Views", value: formatNumber(summary.totalViews) },
    { label: "Avg rating", value: summary.avgRating.toFixed(2) },
  ];

  return (
    <div className="space-y-3 border-b border-slate-100 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-64 flex-1">
          <span className="sr-only">Search catalog items</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            data-testid="grid-search"
            className="pl-9"
            placeholder="Search title, category, description, tags"
            value={filters.query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </label>
        <Select
          aria-label="Item type"
          data-testid="grid-type"
          value={filters.type}
          onChange={(event) => onTypeChange(event.target.value as ItemType | "all")}
        >
          <option value="all">All types</option>
          {ITEM_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </Select>
        <label className="inline-flex select-none items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            data-testid="grid-open-only"
            checked={filters.openOnly}
            onChange={(event) => onOpenOnlyChange(event.target.checked)}
            className="rounded border-slate-300 text-teal-600"
          />
          Open deadlines only
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
          {stats.map((stat) => (
            <div key={stat.label} className="flex gap-1.5">
              <dt>{stat.label}:</dt>
              <dd className="font-semibold text-slate-800">{stat.value}</dd>
            </div>
          ))}
        </dl>
        {selectedCount > 0 && (
          <div className="flex items-center gap-2" data-testid="grid-selection">
            <span className="text-xs font-semibold text-slate-600">
              {formatNumber(selectedCount)} selected
            </span>
            <Button variant="ghost" className="min-h-8 px-2" onClick={onClearSelection}>
              <X className="size-4" />
              Clear
            </Button>
            <Button variant="danger" className="min-h-8 px-3" onClick={onDeleteSelected}>
              <Trash2 className="size-4" />
              Delete selected
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
