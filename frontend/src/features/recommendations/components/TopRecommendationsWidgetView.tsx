import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import type { AsyncSliceState, Recommendation } from "@/shared/types";
import { AsyncStateBoundary } from "@/shared/ui";
import { RecommendationCard } from "./RecommendationCard";

export interface TopRecommendationsWidgetViewProps {
  previewState: AsyncSliceState<Recommendation[]>;
  busyItemId: string | null;
  onAction: (itemId: string, action: "save" | "apply" | "view") => void;
  onRetry: () => void;
}

/**
 * Pure presenter widget displaying top recommendations on the composed Dashboard page.
 */
export function TopRecommendationsWidgetView({
  previewState,
  busyItemId,
  onAction,
  onRetry,
}: TopRecommendationsWidgetViewProps) {
  return (
    <section>
      <div className="mb-4 flex items-end justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Recommended for you</h2>
          <p className="mt-1 text-sm text-slate-500">
            Opportunities selected to close your KPI gaps.
          </p>
        </div>
        <Link
          to="/recommendations"
          className="flex items-center gap-1 text-sm font-semibold text-teal-700"
        >
          View all <ArrowRight className="size-4" />
        </Link>
      </div>

      <AsyncStateBoundary
        status={previewState.status}
        error={previewState.error}
        onRetry={onRetry}
        isEmpty={previewState.data.length === 0}
        emptyTitle="No recommendations yet"
        emptyDescription="Explore the catalog and interact with items to improve your recommendations."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {previewState.data.map((rec) => (
            <RecommendationCard
              key={rec.item.id}
              recommendation={rec}
              busy={busyItemId === rec.item.id}
              onAction={(action) => onAction(rec.item.id, action)}
            />
          ))}
        </div>
      </AsyncStateBoundary>
    </section>
  );
}
