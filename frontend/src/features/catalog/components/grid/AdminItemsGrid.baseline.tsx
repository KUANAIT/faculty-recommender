import type { Item, ItemType } from "@/shared/types";
import { countRender, itemTitle } from "@/shared/utils";
import {
  CostCell,
  DeadlineCell,
  RatingCell,
  RowActions,
  SORTABLE_COLUMNS,
  SortIcon,
  TitleCell,
  TypeCell,
  ViewsCell,
} from "./cells";
import type { GridFilters, SortKey, SortState } from "./gridModel";
import { GridToolbar } from "./GridToolbar";

/**
 * INITIAL VERSION (Assignment 2 baseline). Kept for A/B measurement; built only with
 * `--mode baseline`. Typical problems of a first implementation, on purpose:
 *  - all state lives in the page container, so every keystroke re-renders the whole page;
 *  - filtering, sorting and summary figures are recomputed on every render;
 *  - the search text of every item is rebuilt and lower-cased on every pass;
 *  - the sort comparator recomputes keys and calls localeCompare on each comparison;
 *  - rows are not memoised and receive new inline callbacks, so all rows re-render;
 *  - every row is in the DOM (no virtualisation).
 */
export interface AdminItemsGridBaselineProps {
  items: Item[];
  filters: GridFilters;
  sort: SortState;
  selectedIds: string[];
  onFiltersChange: (filters: GridFilters) => void;
  onSortChange: (sort: SortState) => void;
  onSelectedChange: (ids: string[]) => void;
  onEdit: (item: Item) => void;
  onDelete: (item: Item) => void;
  onDeleteMany: (ids: string[]) => void;
}

function value(item: Item, key: SortKey): string | number {
  switch (key) {
    case "name":
      return itemTitle(item);
    case "type":
      return item.type;
    case "category":
      return item.category;
    case "deadline":
      return item.deadline ? new Date(item.deadline).getTime() : Number.POSITIVE_INFINITY;
    case "cost":
      return item.cost ?? 0;
    case "views":
      return item.stats?.views ?? 0;
    case "rating":
      return item.stats?.avgRating ?? 0;
  }
}

function ItemRow({
  item,
  selected,
  now,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: Item;
  selected: boolean;
  now: number;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  countRender("ItemRow");
  return (
    <tr
      data-row
      aria-selected={selected}
      style={{ height: 56 }}
      className={selected ? "bg-teal-50/60" : "bg-white hover:bg-slate-50"}
    >
      <td className="px-4">
        <input
          type="checkbox"
          aria-label={`Select ${item.name}`}
          checked={selected}
          onChange={onToggle}
          className="rounded border-slate-300 text-teal-600"
        />
      </td>
      <td className="max-w-80 px-4">
        <TitleCell item={item} />
      </td>
      <td className="px-4">
        <TypeCell item={item} />
      </td>
      <td className="px-4 text-slate-600">{item.category}</td>
      <td className="px-4">
        <DeadlineCell item={item} now={now} />
      </td>
      <td className="px-4 text-right tabular-nums text-slate-700">
        <CostCell item={item} />
      </td>
      <td className="px-4 text-right tabular-nums text-slate-700">
        <ViewsCell item={item} />
      </td>
      <td className="px-4 text-right tabular-nums text-slate-700">
        <RatingCell item={item} />
      </td>
      <td className="px-4">
        <RowActions onEdit={onEdit} onDelete={onDelete} />
      </td>
    </tr>
  );
}

export function AdminItemsGrid({
  items,
  filters,
  sort,
  selectedIds,
  onFiltersChange,
  onSortChange,
  onSelectedChange,
  onEdit,
  onDelete,
  onDeleteMany,
}: AdminItemsGridBaselineProps) {
  countRender("AdminItemsGrid");
  const now = Date.now();
  const query = filters.query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    const text = [
      itemTitle(item),
      item.category,
      item.description,
      ...(item.tags ?? []),
      ...(item.kpis ?? []),
    ]
      .join(" ")
      .toLowerCase();
    const open = !item.deadline || new Date(item.deadline).getTime() >= now;
    return (
      (filters.type === "all" || item.type === filters.type) &&
      (!filters.openOnly || open) &&
      (!query || text.includes(query))
    );
  });

  const rows = [...filtered].sort((a, b) => {
    const va = value(a, sort.key);
    const vb = value(b, sort.key);
    const result =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), "en", { sensitivity: "base", numeric: true });
    return result === 0
      ? a.id.localeCompare(b.id, "en", { sensitivity: "base", numeric: true })
      : sort.direction === "asc"
        ? result
        : -result;
  });

  const rated = filtered.filter((item) => item.stats?.ratingCount);
  const summary = {
    shown: filtered.length,
    open: filtered.filter((item) => !item.deadline || new Date(item.deadline).getTime() >= now)
      .length,
    rolling: filtered.filter((item) => !item.deadline).length,
    totalFunding: filtered.reduce((sum, item) => sum + (item.grant?.fundingAmount ?? 0), 0),
    totalViews: filtered.reduce((sum, item) => sum + (item.stats?.views ?? 0), 0),
    avgRating: rated.length
      ? rated.reduce((sum, item) => sum + (item.stats?.avgRating ?? 0), 0) / rated.length
      : 0,
  };

  const allSelected = rows.length > 0 && rows.every((item) => selectedIds.includes(item.id));

  return (
    <div data-testid="items-grid" data-variant="baseline">
      <GridToolbar
        filters={filters}
        summary={summary}
        total={items.length}
        selectedCount={selectedIds.length}
        onQueryChange={(q) => onFiltersChange({ ...filters, query: q })}
        onTypeChange={(type: ItemType | "all") => onFiltersChange({ ...filters, type })}
        onOpenOnlyChange={(openOnly) => onFiltersChange({ ...filters, openOnly })}
        onClearSelection={() => onSelectedChange([])}
        onDeleteSelected={() => {
          onDeleteMany(selectedIds);
          onSelectedChange([]);
        }}
      />
      <div
        data-testid="grid-scroll"
        className="overflow-auto"
        style={{ height: "max(420px, calc(100vh - 360px))" }}
      >
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase text-slate-400">
            <tr>
              {SORTABLE_COLUMNS.map((column, i) => (
                <th
                  key={column.label || i}
                  className={`px-4 py-2.5 ${column.align === "right" ? "text-right" : ""}`}
                >
                  {i === 0 ? (
                    <input
                      type="checkbox"
                      aria-label="Select all shown items"
                      checked={allSelected}
                      onChange={() =>
                        onSelectedChange(allSelected ? [] : rows.map((item) => item.id))
                      }
                      className="rounded border-slate-300 text-teal-600"
                    />
                  ) : column.key ? (
                    <button
                      type="button"
                      data-testid={`sort-${column.key}`}
                      onClick={() =>
                        onSortChange(
                          sort.key === column.key
                            ? {
                                key: column.key,
                                direction: sort.direction === "asc" ? "desc" : "asc",
                              }
                            : { key: column.key!, direction: "asc" },
                        )
                      }
                      className="inline-flex items-center gap-1 uppercase hover:text-slate-700"
                    >
                      {column.label}
                      <SortIcon column={column.key} sort={sort} />
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                now={now}
                selected={selectedIds.includes(item.id)}
                onToggle={() =>
                  onSelectedChange(
                    selectedIds.includes(item.id)
                      ? selectedIds.filter((id) => id !== item.id)
                      : [...selectedIds, item.id],
                  )
                }
                onEdit={() => onEdit(item)}
                onDelete={() => onDelete(item)}
              />
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="p-10 text-center text-sm text-slate-500">No items match the filters.</p>
        )}
      </div>
    </div>
  );
}
