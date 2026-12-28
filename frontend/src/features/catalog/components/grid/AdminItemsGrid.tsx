import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { List, type RowComponentProps } from "react-window";
import type { Item, ItemType } from "@/shared/types";
import { countRender, perfFlag } from "@/shared/utils";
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
import {
  buildIndex,
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  filterIndex,
  GRID_COLUMNS,
  ROW_HEIGHT,
  sortRows,
  summarize,
  type GridFilters,
  type SortKey,
  type SortState,
} from "./gridModel";
import { GridToolbar } from "./GridToolbar";

export interface AdminItemsGridProps {
  items: Item[];
  onEdit: (item: Item) => void;
  onDelete?: (item: Item) => void;
  /** Omitted for roles that may not delete: row selection exists only for bulk delete. */
  onDeleteMany?: (ids: string[]) => Promise<boolean>;
}

interface ItemRowProps {
  item: Item;
  selected: boolean;
  now: number;
  /** Position in the sorted list; the row derives its offset from it (fixed row height). */
  position: number;
  onToggle?: (id: string) => void;
  onEdit: (item: Item) => void;
  onDelete?: (item: Item) => void;
}

/**
 * One grid row. React.memo skips it unless its own item, selection flag or position
 * changed; every callback it receives is a stable useCallback reference.
 */
const ItemRow = memo(function ItemRow({
  item,
  selected,
  now,
  position,
  onToggle,
  onEdit,
  onDelete,
}: ItemRowProps) {
  countRender("ItemRow");
  return (
    <div
      role="row"
      aria-rowindex={position + 2}
      aria-selected={selected}
      data-row
      style={{
        position: "absolute",
        left: 0,
        width: "100%",
        height: ROW_HEIGHT,
        transform: `translateY(${position * ROW_HEIGHT}px)`,
        gridTemplateColumns: GRID_COLUMNS,
      }}
      className={`grid items-center border-b border-slate-100 px-2 text-sm ${
        selected ? "bg-teal-50/60" : "bg-white hover:bg-slate-50"
      }`}
    >
      <div role="cell" className="px-2">
        {onToggle && (
          <input
            type="checkbox"
            aria-label={`Select ${item.name}`}
            checked={selected}
            onChange={() => onToggle(item.id)}
            className="rounded border-slate-300 text-teal-600"
          />
        )}
      </div>
      <div role="cell" className="min-w-0 px-2">
        <TitleCell item={item} />
      </div>
      <div role="cell" className="px-2">
        <TypeCell item={item} />
      </div>
      <div role="cell" className="truncate px-2 text-slate-600">
        {item.category}
      </div>
      <div role="cell" className="px-2">
        <DeadlineCell item={item} now={now} />
      </div>
      <div role="cell" className="px-2 text-right tabular-nums text-slate-700">
        <CostCell item={item} />
      </div>
      <div role="cell" className="px-2 text-right tabular-nums text-slate-700">
        <ViewsCell item={item} />
      </div>
      <div role="cell" className="px-2 text-right tabular-nums text-slate-700">
        <RatingCell item={item} />
      </div>
      <div role="cell" className="px-2">
        <RowActions onEdit={() => onEdit(item)} onDelete={onDelete && (() => onDelete(item))} />
      </div>
    </div>
  );
});

interface VirtualRowProps {
  rows: Item[];
  selected: ReadonlySet<string>;
  now: number;
  onToggle?: (id: string) => void;
  onEdit: (item: Item) => void;
  onDelete?: (item: Item) => void;
}

/**
 * Adapter between react-window and the memoised ItemRow. react-window hands every row a new
 * style object whenever rowProps changes; ItemRow takes only primitives and stable
 * references instead, so a selection change re-renders one ItemRow, not every visible one.
 */
function VirtualRow({
  index,
  rows,
  selected,
  now,
  onToggle,
  onEdit,
  onDelete,
}: RowComponentProps<VirtualRowProps>) {
  const item = rows[index];
  return (
    <ItemRow
      item={item}
      selected={selected.has(item.id)}
      now={now}
      position={index}
      onToggle={onToggle}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}

const GridHeader = memo(function GridHeader({
  sort,
  allSelected,
  onSort,
  onToggleAll,
}: {
  sort: SortState;
  allSelected: boolean;
  onSort: (key: SortKey) => void;
  onToggleAll?: () => void;
}) {
  return (
    <div
      role="row"
      aria-rowindex={1}
      style={{ gridTemplateColumns: GRID_COLUMNS }}
      className="grid items-center border-b border-slate-200 bg-slate-50 px-2 py-2.5 text-xs font-semibold uppercase text-slate-400"
    >
      {SORTABLE_COLUMNS.map((column, i) => (
        <div
          key={column.label || i}
          role="columnheader"
          className={`px-2 ${column.align === "right" ? "text-right" : ""}`}
        >
          {i === 0 ? (
            onToggleAll && (
              <input
                type="checkbox"
                aria-label="Select all shown items"
                checked={allSelected}
                onChange={onToggleAll}
                className="rounded border-slate-300 text-teal-600"
              />
            )
          ) : column.key ? (
            <button
              type="button"
              data-testid={`sort-${column.key}`}
              onClick={() => onSort(column.key!)}
              className="inline-flex items-center gap-1 uppercase hover:text-slate-700"
            >
              {column.label}
              <SortIcon column={column.key} sort={sort} />
            </button>
          ) : (
            column.label
          )}
        </div>
      ))}
    </div>
  );
});

/**
 * Optimised catalog grid: colocated state, memoised data pipeline, stable callbacks,
 * memoised rows and windowed rendering (only the visible rows plus overscan exist in the DOM).
 */
export const AdminItemsGrid = memo(function AdminItemsGrid({
  items,
  onEdit,
  onDelete,
  onDeleteMany,
}: AdminItemsGridProps) {
  const [filters, setFilters] = useState<GridFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());

  // Typing updates the input at once; the filter pass runs on the deferred value, so React
  // can interrupt it when the next keystroke arrives.
  const deferredQuery = useDeferredValue(filters.query);

  // Stage 1: per-item search text and deadline status, rebuilt only when the data changes.
  const now = useMemo(() => Date.now(), [items]);
  const index = useMemo(() => buildIndex(items, now), [items, now]);
  // Stage 2: filter, only when the query, type or deadline filter changes.
  const filtered = useMemo(
    () => filterIndex(index, { ...filters, query: deferredQuery }),
    [index, deferredQuery, filters.type, filters.openOnly],
  );
  // Stage 3: sort and summarise. Selecting a row or opening the editor reuses all three.
  const rows = useMemo(() => sortRows(filtered, sort), [filtered, sort]);
  const summary = useMemo(() => summarize(filtered), [filtered]);

  const onQueryChange = useCallback((query: string) => setFilters((f) => ({ ...f, query })), []);
  const onTypeChange = useCallback(
    (type: ItemType | "all") => setFilters((f) => ({ ...f, type })),
    [],
  );
  const onOpenOnlyChange = useCallback(
    (openOnly: boolean) => setFilters((f) => ({ ...f, openOnly })),
    [],
  );
  const onSort = useCallback(
    (key: SortKey) =>
      setSort((s) =>
        s.key === key
          ? { key, direction: s.direction === "asc" ? "desc" : "asc" }
          : { key, direction: "asc" },
      ),
    [],
  );
  const onToggle = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );
  const allSelected = rows.length > 0 && rows.every((item) => selected.has(item.id));
  const onToggleAll = useCallback(
    () => setSelected(allSelected ? new Set() : new Set(rows.map((item) => item.id))),
    [allSelected, rows],
  );
  const onClearSelection = useCallback(() => setSelected(new Set()), []);
  const onDeleteSelected = useCallback(async () => {
    // Cancelling keeps the selection.
    if (await onDeleteMany?.([...selected])) setSelected(new Set());
  }, [onDeleteMany, selected]);

  const selectable = Boolean(onDeleteMany);
  // react-window re-renders the visible rows when rowProps changes identity, so keep it stable.
  const rowProps = useMemo<VirtualRowProps>(
    () => ({
      rows,
      selected,
      now,
      onToggle: selectable ? onToggle : undefined,
      onEdit,
      onDelete,
    }),
    [rows, selected, now, selectable, onToggle, onEdit, onDelete],
  );

  countRender("AdminItemsGrid");

  return (
    <div data-testid="items-grid" data-variant="optimized">
      <GridToolbar
        filters={filters}
        summary={summary}
        total={items.length}
        selectedCount={selected.size}
        onQueryChange={onQueryChange}
        onTypeChange={onTypeChange}
        onOpenOnlyChange={onOpenOnlyChange}
        onClearSelection={onClearSelection}
        onDeleteSelected={() => void onDeleteSelected()}
      />
      <div role="table" aria-rowcount={rows.length + 1} className="overflow-x-auto">
        <div className="min-w-[1100px]">
          <GridHeader
            sort={sort}
            allSelected={allSelected}
            onSort={onSort}
            onToggleAll={selectable ? onToggleAll : undefined}
          />
          {rows.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">No items match the filters.</p>
          ) : perfFlag("novirt") ? (
            // Ablation (bench builds only): memoised rows without windowing.
            <div
              data-testid="grid-scroll"
              className="overflow-auto"
              style={{ height: "max(420px, calc(100vh - 360px))" }}
            >
              <div className="relative" style={{ height: rows.length * ROW_HEIGHT }}>
                {rows.map((item, i) => (
                  <ItemRow
                    key={i}
                    item={item}
                    selected={selected.has(item.id)}
                    now={now}
                    position={i}
                    onToggle={selectable ? onToggle : undefined}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </div>
          ) : (
            <List
              data-testid="grid-scroll"
              rowComponent={VirtualRow}
              rowCount={rows.length}
              rowHeight={ROW_HEIGHT}
              rowProps={rowProps}
              overscanCount={6}
              style={{ height: "max(420px, calc(100vh - 360px))" }}
            />
          )}
        </div>
      </div>
    </div>
  );
});
