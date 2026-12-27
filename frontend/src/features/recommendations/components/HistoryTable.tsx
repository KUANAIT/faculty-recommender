import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Send,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { Link } from "react-router";
import { useReturnState } from "@/shared/hooks";
import type { Interaction, InteractionType, Outcome } from "@/shared/types";
import { Badge, Button, Card } from "@/shared/ui";
import { formatDate, formatType, itemTitle } from "@/shared/utils";

function typeIcon(type: InteractionType | string) {
  switch (type) {
    case "save":
      return <Bookmark className="size-3.5" />;
    case "apply":
      return <Send className="size-3.5" />;
    case "complete":
      return <Trophy className="size-3.5" />;
    case "rate":
      return <Star className="size-3.5" />;
    case "view":
    default:
      return <Eye className="size-3.5" />;
  }
}

function toneForType(type: InteractionType | string): "slate" | "teal" | "amber" | "blue" {
  switch (type) {
    case "save":
      return "amber";
    case "apply":
    case "complete":
      return "teal";
    case "rate":
      return "blue";
    case "view":
    default:
      return "slate";
  }
}

export interface HistoryTableProps {
  items: Interaction[];
  completedIds: Set<string>;
  busyItemId: string | null;
  page: number;
  totalPages: number;
  total: number;
  onComplete: (itemId: string, outcome: Outcome) => void;
  onShowCompletionsTab: () => void;
  onPageChange: (page: number) => void;
}

/**
 * Pure presenter for the chronological interaction timeline and outcome recording actions.
 */
export function HistoryTable({
  items,
  completedIds,
  busyItemId,
  page,
  totalPages,
  total,
  onComplete,
  onShowCompletionsTab,
  onPageChange,
}: HistoryTableProps) {
  const returnState = useReturnState();
  return (
    <Card className="p-5 sm:p-7">
      <div className="relative ml-4 border-l border-slate-200">
        {items.map((entry) => {
          const key = entry.interactionId || entry.id || `${entry.itemId}-${entry.timestamp}`;
          const title =
            entry.itemName || (entry.item ? itemTitle(entry.item) : `Item ${entry.itemId}`);
          const itemType = entry.itemType || entry.item?.type;
          const date = entry.timestamp || entry.createdAt;

          return (
            <div className="relative pb-7 pl-8 last:pb-0" key={key}>
              <span
                className={`absolute -left-4 grid size-8 place-items-center rounded-full border-4 border-white ${
                  entry.type === "save"
                    ? "bg-amber-100 text-amber-700"
                    : entry.type === "apply"
                      ? "bg-teal-100 text-teal-700"
                      : entry.type === "complete"
                        ? "bg-emerald-100 text-emerald-700"
                        : entry.type === "rate"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-slate-100 text-slate-600"
                }`}
              >
                {typeIcon(entry.type)}
              </span>

              <div className="flex flex-col justify-between gap-2 sm:flex-row">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.itemId ? (
                      <Link
                        to={`/items/${entry.itemId}`}
                        state={returnState}
                        className="font-semibold text-slate-900 transition hover:text-teal-700"
                      >
                        {title}
                      </Link>
                    ) : (
                      <h3 className="font-semibold text-slate-900">{title}</h3>
                    )}
                    <Badge tone={toneForType(entry.type)}>{entry.type}</Badge>
                    {itemType && (
                      <span className="text-xs text-slate-400">{formatType(itemType)}</span>
                    )}
                    {entry.category && (
                      <span className="text-xs text-slate-400">• {entry.category}</span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-500">
                    {entry.outcome && (
                      <span
                        className={`flex items-center gap-1 font-medium ${
                          entry.outcome === "success" ? "text-emerald-600" : "text-red-600"
                        }`}
                      >
                        {entry.outcome === "success" ? (
                          <Check className="size-4" />
                        ) : (
                          <X className="size-4" />
                        )}
                        Outcome: {entry.outcome}
                      </span>
                    )}
                    {entry.rating && (
                      <span className="flex items-center gap-1 font-medium text-amber-600">
                        <Star className="size-4 fill-amber-400 text-amber-400" />
                        Rated {entry.rating}/5
                      </span>
                    )}
                    {entry.note && (
                      <span className="rounded bg-slate-50 px-2 py-0.5 text-xs italic text-slate-600">
                        Note: "{entry.note}"
                      </span>
                    )}
                  </div>

                  {entry.type === "apply" && entry.itemId && (
                    completedIds.has(entry.itemId) ? (
                      <div className="mt-3 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          <Check className="size-3" />
                          Completed
                        </span>
                        <span className="text-xs text-slate-400">
                          Result recorded in{" "}
                          <button
                            type="button"
                            onClick={onShowCompletionsTab}
                            className="font-medium text-teal-700 hover:underline"
                          >
                            Completions
                          </button>
                        </span>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          Track outcome:
                        </span>
                        <button
                          type="button"
                          disabled={busyItemId === entry.itemId}
                          onClick={() => onComplete(entry.itemId, "success")}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <Check className="size-3.5" />
                          Mark Success
                        </button>
                        <button
                          type="button"
                          disabled={busyItemId === entry.itemId}
                          onClick={() => onComplete(entry.itemId, "fail")}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          <X className="size-3.5 text-red-500" />
                          Not successful
                        </button>
                      </div>
                    )
                  )}
                </div>
                <time className="shrink-0 text-xs text-slate-400">{formatDate(date)}</time>
              </div>
            </div>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3 border-t border-slate-100 pt-5">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft className="size-4" />
            Previous
          </Button>
          <span className="text-sm text-slate-500">
            Page <strong>{page}</strong> of {totalPages} ({total} total)
          </span>
          <Button
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            Next
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}
    </Card>
  );
}
