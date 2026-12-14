import type { AsyncSliceState, InteractionType, Outcome } from "@/shared/types";
import { AsyncStateBoundary, PageHeader } from "@/shared/ui";
import type { HistorySliceData } from "../model/recommendationsSlice";
import { HistoryTable } from "./HistoryTable";

const typeTabs: Array<{ label: string; value?: InteractionType }> = [
  { label: "All activity" },
  { label: "Saved", value: "save" },
  { label: "Applications", value: "apply" },
  { label: "Completions", value: "complete" },
  { label: "Ratings", value: "rate" },
  { label: "Views", value: "view" },
];

export interface HistoryViewProps {
  historyState: AsyncSliceState<HistorySliceData>;
  selectedType?: InteractionType;
  page: number;
  busyItemId: string | null;
  hideCompletedApps: boolean;
  onSelectType: (type?: InteractionType) => void;
  onToggleHideCompleted: (value: boolean) => void;
  onPageChange: (page: number) => void;
  onComplete: (itemId: string, outcome: Outcome) => void;
  onRetry: () => void;
}

/**
 * Pure presenter for interaction history filters, pending applications filter, and timeline.
 */
export function HistoryView({
  historyState,
  selectedType,
  page,
  busyItemId,
  hideCompletedApps,
  onSelectType,
  onToggleHideCompleted,
  onPageChange,
  onComplete,
  onRetry,
}: HistoryViewProps) {
  const { items, total, totalPages, completedIds } = historyState.data;
  const completedSet = new Set(completedIds);
  const resolvedTotalPages = totalPages || Math.max(1, Math.ceil(total / 20));

  const displayedItems =
    selectedType === "apply" && hideCompletedApps
      ? items.filter((entry) => !completedSet.has(entry.itemId))
      : items;

  return (
    <div>
      <PageHeader
        eyebrow="Activity log"
        title="My history"
        description="A chronological record of your interactions with academic opportunities."
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {typeTabs.map((tab) => {
          const isActive = selectedType === tab.value;
          return (
            <button
              key={tab.label}
              onClick={() => onSelectType(tab.value)}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${
                isActive
                  ? "bg-teal-700 text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {selectedType === "apply" && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={hideCompletedApps}
              onChange={(e) => onToggleHideCompleted(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Show active/pending applications only (hide completed)
          </label>
          <span className="text-xs text-slate-400">
            {items.filter((i) => completedSet.has(i.itemId)).length} completed
          </span>
        </div>
      )}

      <AsyncStateBoundary
        status={historyState.status}
        error={historyState.error}
        onRetry={onRetry}
        isEmpty={displayedItems.length === 0}
        emptyTitle={selectedType ? `No ${selectedType} activity found` : "No activity yet"}
        emptyDescription={
          selectedType
            ? "Try selecting another filter tab or browse the catalog."
            : "Your saves, applications, completions, and ratings will appear here."
        }
      >
        <HistoryTable
          items={displayedItems}
          completedIds={completedSet}
          busyItemId={busyItemId}
          page={page}
          totalPages={resolvedTotalPages}
          total={total}
          onComplete={onComplete}
          onShowCompletionsTab={() => onSelectType("complete")}
          onPageChange={onPageChange}
        />
      </AsyncStateBoundary>
    </div>
  );
}
