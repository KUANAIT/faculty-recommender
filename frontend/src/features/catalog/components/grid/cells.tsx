import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Star, Trash2 } from "lucide-react";
import type { Item } from "@/shared/types";
import { Badge } from "@/shared/ui";
import {
  formatCurrency,
  formatDate,
  formatKpiLabel,
  formatNumber,
  formatType,
  itemTitle,
} from "@/shared/utils";
import type { SortKey, SortState } from "./gridModel";

export const SORTABLE_COLUMNS: ReadonlyArray<{
  key: SortKey | null;
  label: string;
  align?: "right";
}> = [
  { key: null, label: "" },
  { key: "name", label: "Item" },
  { key: "type", label: "Type" },
  { key: "category", label: "Category" },
  { key: "deadline", label: "Deadline" },
  { key: "cost", label: "Cost", align: "right" },
  { key: "views", label: "Views", align: "right" },
  { key: "rating", label: "Rating", align: "right" },
  { key: null, label: "Actions", align: "right" },
];

export function SortIcon({ column, sort }: { column: SortKey; sort: SortState }) {
  if (sort.key !== column) return <ArrowUpDown className="size-3 opacity-40" />;
  return sort.direction === "asc" ? (
    <ArrowUp className="size-3" />
  ) : (
    <ArrowDown className="size-3" />
  );
}

/** Cell contents shared by the baseline <table> and the virtualised div grid. */
export function TitleCell({ item }: { item: Item }) {
  const kpis = (item.kpiTargets ?? []).map((t) => formatKpiLabel(t.kpi)).join(", ");
  return (
    <div className="min-w-0">
      <p className="truncate font-semibold text-slate-900" title={itemTitle(item)}>
        {itemTitle(item)}
      </p>
      <p className="truncate text-xs text-slate-400">{kpis || "No KPI targets"}</p>
    </div>
  );
}

export function TypeCell({ item }: { item: Item }) {
  return <Badge tone="teal">{formatType(item.type)}</Badge>;
}

export function DeadlineCell({ item, now }: { item: Item; now: number }) {
  if (!item.deadline) return <span className="text-slate-400">Rolling</span>;
  const closed = Date.parse(item.deadline) < now;
  return (
    <span className={closed ? "text-slate-400 line-through" : "text-slate-700"}>
      {formatDate(item.deadline)}
    </span>
  );
}

export function CostCell({ item }: { item: Item }) {
  return <>{formatCurrency(item.cost)}</>;
}

export function ViewsCell({ item }: { item: Item }) {
  return <>{formatNumber(item.stats?.views)}</>;
}

export function RatingCell({ item }: { item: Item }) {
  const rating = item.stats?.avgRating ?? 0;
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <Star className="size-3.5 fill-amber-400 text-amber-400" />
      {rating ? rating.toFixed(1) : "–"}
    </span>
  );
}

export function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete?: () => void }) {
  return (
    <div className="flex justify-end gap-1">
      <button
        type="button"
        onClick={onEdit}
        data-testid="row-edit"
        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label="Edit item"
      >
        <Pencil className="size-4" />
      </button>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
          aria-label="Delete item"
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </div>
  );
}
