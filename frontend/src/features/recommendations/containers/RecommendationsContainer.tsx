import { useCallback, useEffect, useState } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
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
  const dispatch = useAppDispatch();
  const feedState = useAppSelector(selectRecommendationsFeed);
  const busyItemId = useAppSelector(selectRecommendationBusyId);
  const stale = useAppSelector(selectRecommendationsStale);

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
    if (stale && feedState.status !== "loading") {
      load();
    }
  }, [stale, feedState.status, load]);

  const handleAction = async (itemId: string, action: "save" | "apply" | "view") => {
    const result = await dispatch(recordRecommendationInteraction({ itemId, type: action }));
    if (recordRecommendationInteraction.fulfilled.match(result) && action !== "save") {
      load();
    }
  };

  return (
    <RecommendationsView
      feedState={feedState}
      selectedType={selectedType}
      limit={limit}
      busyItemId={busyItemId}
      onSelectType={setSelectedType}
      onChangeLimit={setLimit}
      onAction={(itemId, action) => void handleAction(itemId, action)}
      onRetry={load}
    />
  );
}
