import { describe, expect, it } from "vitest";
import { generateItems } from "@/app/benchmark/mockData";
import type { Item } from "@/shared/types";
import {
  buildIndex,
  filterIndex,
  searchText,
  sortRows,
  sortValue,
  summarize,
  type GridFilters,
  type SortState,
} from "./gridModel";

const now = Date.UTC(2026, 11, 21);
const items = generateItems(2000);

/** Straightforward reference: what the baseline grid computes, written as plainly as possible. */
function reference(list: Item[], filters: GridFilters, sort: SortState) {
  const q = filters.query.trim().toLowerCase();
  const filtered = list.filter(
    (item) =>
      (filters.type === "all" || item.type === filters.type) &&
      (!filters.openOnly || !item.deadline || Date.parse(item.deadline) >= now) &&
      (!q || searchText(item).includes(q)),
  );
  const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
  const sorted = [...filtered].sort((a, b) => {
    const va = sortValue(a, sort.key);
    const vb = sortValue(b, sort.key);
    const r =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : collator.compare(String(va), String(vb));
    return r === 0 ? collator.compare(a.id, b.id) : sort.direction === "asc" ? r : -r;
  });
  return { filtered, sorted };
}

describe("grid data pipeline", () => {
  const index = buildIndex(items, now);
  const cases: Array<[GridFilters, SortState]> = [
    [
      { query: "", type: "all", openOnly: false },
      { key: "name", direction: "asc" },
    ],
    [
      { query: "machine", type: "all", openOnly: false },
      { key: "views", direction: "desc" },
    ],
    [
      { query: "", type: "grant", openOnly: true },
      { key: "deadline", direction: "asc" },
    ],
    [
      { query: "Scopus", type: "journal", openOnly: false },
      { key: "rating", direction: "desc" },
    ],
    [
      { query: "no-such-text", type: "all", openOnly: false },
      { key: "cost", direction: "asc" },
    ],
  ];

  it.each(cases)("matches the reference for %j sorted by %j", (filters, sort) => {
    const expected = reference(items, filters, sort);
    const filtered = filterIndex(index, filters);
    expect(sortRows(filtered, sort).map((i) => i.id)).toEqual(expected.sorted.map((i) => i.id));
    expect(summarize(filtered).shown).toBe(expected.filtered.length);
  });

  it("returns the same index array when no filter is active (no needless copy)", () => {
    expect(filterIndex(index, { query: " ", type: "all", openOnly: false })).toBe(index);
  });

  it("summarises funding, views and rating in one pass", () => {
    const s = summarize(index);
    expect(s.totalViews).toBe(items.reduce((sum, i) => sum + (i.stats?.views ?? 0), 0));
    expect(s.totalFunding).toBe(items.reduce((sum, i) => sum + (i.grant?.fundingAmount ?? 0), 0));
    expect(s.rolling).toBe(items.filter((i) => !i.deadline).length);
  });
});
