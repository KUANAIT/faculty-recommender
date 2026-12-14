import { useCallback, useEffect, useState } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { ItemType } from "@/shared/types";
import { RecommendationsView } from "../components/RecommendationsView";
import {
  fetchRecommendations,
  recordRecommendationInteraction,
  selectRecommendationBusyId,
  selectRecommendationsFeed,
  selectRecommendationsStale,
} from "../model/recommendationsSlice";

export function RecommendationsContainer({ defaultLimit = 10 }: { defaultLimit?: number }) {
  const dispatch = useFeatureDispatch();
  const feedState = useFeatureSelector(selectRecommendationsFeed);
  const busyItemId = useFeatureSelector(selectRecommendationBusyId);
  const stale = useFeatureSelector(selectRecommendationsStale);

  const [selectedType, setSelectedType] = useState<ItemType | undefined>();
  const [limit, setLimit] = useState(defaultLimit);

  useEffect(() => {
    setLimit(defaultLimit);
  }, [defaultLimit]);

  const load = useCallback(() => {
    void dispatch(fetchRecommendations({ limit, type: selectedType }));
  }, [dispatch, limit, selectedType]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (stale && feedState.status === "succeeded") {
      load();
    }
  }, [stale, feedState.status, load]);

  const handleAction = (itemId: string, action: "save" | "apply" | "view") => {
    void dispatch(recordRecommendationInteraction({ itemId, type: action }));
  };

  return (
    <RecommendationsView
      feedState={feedState}
      selectedType={selectedType}
      limit={limit}
      busyItemId={busyItemId}
      onSelectType={setSelectedType}
      onChangeLimit={setLimit}
      onAction={handleAction}
      onRetry={load}
    />
  );
}
