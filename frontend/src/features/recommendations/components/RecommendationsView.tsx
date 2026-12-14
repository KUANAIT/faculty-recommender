import { Clock3, DatabaseZap, Sparkles } from "lucide-react";
import type { AsyncSliceState, ItemType, RecommendationsResponse } from "@/shared/types";
import { AsyncStateBoundary, Badge, Card, PageHeader, Select } from "@/shared/ui";
import { formatDate } from "@/shared/utils";
import { RecommendationCard } from "./RecommendationCard";

const tabs: Array<{ label: string; value?: ItemType }> = [
  { label: "All" },
  { label: "Journals", value: "journal" },
  { label: "Grants", value: "grant" },
  { label: "Courses", value: "course" },
  { label: "Conferences", value: "conference" },
];

export interface RecommendationsViewProps {
  feedState: AsyncSliceState<RecommendationsResponse | null>;
  selectedType?: ItemType;
  limit: number;
  busyItemId: string | null;
  onSelectType: (type?: ItemType) => void;
  onChangeLimit: (limit: number) => void;
  onAction: (itemId: string, action: "save" | "apply" | "view") => void;
  onRetry: () => void;
}

/**
 * Pure presenter for personalized recommendations feed.
 */
export function RecommendationsView({
  feedState,
  selectedType,
  limit,
  busyItemId,
  onSelectType,
  onChangeLimit,
  onAction,
  onRetry,
}: RecommendationsViewProps) {
  const data = feedState.data;

  return (
    <div>
      <PageHeader
        eyebrow="Personalized discovery"
        title="Recommendations"
        description="Ranked opportunities based on your profile, activity, and current KPI gaps."
        actions={
          <Select
            value={limit}
            onChange={(e) => onChangeLimit(Number(e.target.value))}
            aria-label="Recommendation limit"
          >
            {[5, 10, 20, 30].map((n) => (
              <option key={n} value={n}>
                Show {n}
              </option>
            ))}
          </Select>
        }
      />

      <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.label}
            onClick={() => onSelectType(tab.value)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${
              selectedType === tab.value
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:border-teal-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {data && (
        <Card className="mb-6 flex flex-wrap items-center gap-2 p-4">
          <Badge tone="teal">
            <Sparkles className="mr-1.5 size-3.5" />
            {data.strategy === "cf" ? "Collaborative filtering" : "Popular — not enough history"}
          </Badge>
          {data.fromCache && (
            <Badge tone="blue">
              <DatabaseZap className="mr-1.5 size-3.5" />
              Served from cache
            </Badge>
          )}
          <span className="ml-auto flex items-center gap-1.5 text-xs text-slate-400">
            <Clock3 className="size-3.5" />
            Generated {formatDate(data.generatedAt)}
          </span>
        </Card>
      )}

      <AsyncStateBoundary
        status={feedState.status}
        error={feedState.error}
        onRetry={onRetry}
        isEmpty={!data?.items.length}
        emptyTitle="No matches found"
        emptyDescription="Try another type or interact with catalog items to strengthen your profile."
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(data?.items || []).map((rec) => (
            <RecommendationCard
              key={rec.item.id}
              recommendation={rec}
              busy={busyItemId === rec.item.id}
              onAction={(action) => onAction(rec.item.id, action)}
            />
          ))}
        </div>
      </AsyncStateBoundary>
    </div>
  );
}
