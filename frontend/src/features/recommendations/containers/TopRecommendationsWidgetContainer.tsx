import { useCallback, useEffect } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { TopRecommendationsWidgetView } from "../components/TopRecommendationsWidgetView";
import {
  fetchTopRecommendations,
  recordRecommendationInteraction,
  selectRecommendationBusyId,
  selectRecommendationsStale,
  selectTopRecommendations,
} from "../model/recommendationsSlice";

export function TopRecommendationsWidgetContainer({ limit = 5 }: { limit?: number }) {
  const dispatch = useFeatureDispatch();
  const previewState = useFeatureSelector(selectTopRecommendations);
  const busyItemId = useFeatureSelector(selectRecommendationBusyId);
  const stale = useFeatureSelector(selectRecommendationsStale);

  const load = useCallback(() => {
    void dispatch(fetchTopRecommendations(limit));
  }, [dispatch, limit]);

  useEffect(() => {
    if (previewState.status === "idle" || (stale && previewState.status === "succeeded")) {
      load();
    }
  }, [previewState.status, stale, load]);

  const handleAction = (itemId: string, action: "save" | "apply" | "view") => {
    void dispatch(recordRecommendationInteraction({ itemId, type: action }));
  };

  return (
    <TopRecommendationsWidgetView
      previewState={previewState}
      busyItemId={busyItemId}
      onAction={handleAction}
      onRetry={load}
    />
  );
}
