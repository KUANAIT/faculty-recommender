import { useCallback, useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { TopRecommendationsWidgetView } from "../components/TopRecommendationsWidgetView";
import {
  fetchTopRecommendations,
  recordRecommendationInteraction,
  selectRecommendationBusyId,
  selectRecommendationsStale,
  selectTopRecommendations,
} from "../model/recommendationsSlice";

export function TopRecommendationsWidgetContainer({ limit = 5 }: { limit?: number }) {
  const dispatch = useAppDispatch();
  const previewState = useAppSelector(selectTopRecommendations);
  const busyItemId = useAppSelector(selectRecommendationBusyId);
  const stale = useAppSelector(selectRecommendationsStale);

  const load = useCallback(() => {
    void dispatch(fetchTopRecommendations(limit));
  }, [dispatch, limit]);

  useEffect(() => {
    if (previewState.status === "idle" || stale) {
      load();
    }
  }, [previewState.status, stale, load]);

  const handleAction = async (itemId: string, action: "save" | "apply" | "view") => {
    const res = await dispatch(recordRecommendationInteraction({ itemId, type: action }));
    if (recordRecommendationInteraction.fulfilled.match(res) && action !== "save") {
      load();
    }
  };

  return (
    <TopRecommendationsWidgetView
      previewState={previewState}
      busyItemId={busyItemId}
      onAction={(itemId, action) => void handleAction(itemId, action)}
      onRetry={load}
    />
  );
}
