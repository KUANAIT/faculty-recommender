import type { Item, ItemType } from "@/shared/types";
import { itemTitle } from "@/shared/utils";

export type SortKey = "name" | "type" | "category" | "deadline" | "cost" | "views" | "rating";
export type SortDirection = "asc" | "desc";

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

export interface GridFilters {
  query: string;
  type: ItemType | "all";
  openOnly: boolean;
}

export interface GridSummary {
  shown: number;
  open: number;
  rolling: number;
  totalFunding: number;
  totalViews: number;
  avgRating: number;
}

export const DEFAULT_FILTERS: GridFilters = { query: "", type: "all", openOnly: false };
export const DEFAULT_SORT: SortState = { key: "name", direction: "asc" };

/** Fixed row height in px. Virtualisation needs it; the baseline table uses the same height. */
export const ROW_HEIGHT = 56;

/** One template for header and rows so the virtualised div grid lines up like a table. */
export const GRID_COLUMNS =
  "44px minmax(260px,2.4fr) 120px minmax(140px,1fr) 120px 110px 90px 90px 96px";

/** Text the search box matches against: title, category, description, tags and KPIs. */
export function searchText(item: Item): string {
  return [
    itemTitle(item),
    item.category,
    item.description,
    ...(item.tags ?? []),
    ...(item.kpis ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

export function isOpen(item: Item, now: number): boolean {
  return !item.deadline || Date.parse(item.deadline) >= now;
}

/** Value used for sorting; dates become timestamps so comparisons are numeric. */
export function sortValue(item: Item, key: SortKey): string | number {
  switch (key) {
    case "name":
      return itemTitle(item);
    case "type":
      return item.type;
    case "category":
      return item.category;
    case "deadline":
      return item.deadline ? Date.parse(item.deadline) : Number.POSITIVE_INFINITY;
    case "cost":
      return item.cost ?? 0;
    case "views":
      return item.stats?.views ?? 0;
    case "rating":
      return item.stats?.avgRating ?? 0;
  }
}

// ---------------------------------------------------------------------------
// Optimised pipeline. Each stage is a pure function so the container can memoise
// it with useMemo on exactly the inputs that stage depends on.
// ---------------------------------------------------------------------------

export interface IndexedItem {
  item: Item;
  text: string;
  open: boolean;
}

/** Built once per data load: lower-cased search text and deadline status per item. */
export function buildIndex(items: readonly Item[], now: number): IndexedItem[] {
  return items.map((item) => ({ item, text: searchText(item), open: isOpen(item, now) }));
}

export function filterIndex(index: readonly IndexedItem[], filters: GridFilters): IndexedItem[] {
  const query = filters.query.trim().toLowerCase();
  if (!query && filters.type === "all" && !filters.openOnly) return index as IndexedItem[];
  return index.filter(
    (row) =>
      (filters.type === "all" || row.item.type === filters.type) &&
      (!filters.openOnly || row.open) &&
      (!query || row.text.includes(query)),
  );
}

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** Decorate-sort-undecorate: each sort key is computed once per row, not per comparison. */
export function sortRows(rows: readonly IndexedItem[], sort: SortState): Item[] {
  const sign = sort.direction === "asc" ? 1 : -1;
  const decorated = rows.map((row) => ({ item: row.item, key: sortValue(row.item, sort.key) }));
  decorated.sort((a, b) => {
    const result =
      typeof a.key === "number" && typeof b.key === "number"
        ? a.key - b.key
        : collator.compare(String(a.key), String(b.key));
    return result === 0 ? collator.compare(a.item.id, b.item.id) : result * sign;
  });
  return decorated.map((entry) => entry.item);
}

/** One pass over the filtered rows. */
export function summarize(rows: readonly IndexedItem[]): GridSummary {
  let open = 0;
  let rolling = 0;
  let totalFunding = 0;
  let totalViews = 0;
  let ratingSum = 0;
  let rated = 0;
  for (const { item, open: isOpenRow } of rows) {
    if (isOpenRow) open += 1;
    if (!item.deadline) rolling += 1;
    totalFunding += item.grant?.fundingAmount ?? 0;
    totalViews += item.stats?.views ?? 0;
    if (item.stats?.ratingCount) {
      ratingSum += item.stats.avgRating;
      rated += 1;
    }
  }
  return {
    shown: rows.length,
    open,
    rolling,
    totalFunding,
    totalViews,
    avgRating: rated ? ratingSum / rated : 0,
  };
}
