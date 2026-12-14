import { useCallback, useEffect, useState } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { InteractionType, Outcome } from "@/shared/types";
import { HistoryView } from "../components/HistoryView";
import {
  fetchInteractionHistory,
  recordRecommendationInteraction,
  selectInteractionHistory,
  selectRecommendationBusyId,
} from "../model/recommendationsSlice";

export function HistoryContainer() {
  const dispatch = useFeatureDispatch();
  const historyState = useFeatureSelector(selectInteractionHistory);
  const busyItemId = useFeatureSelector(selectRecommendationBusyId);

  const [selectedType, setSelectedType] = useState<InteractionType | undefined>();
  const [page, setPage] = useState(1);
  const [hideCompletedApps, setHideCompletedApps] = useState(false);

  const load = useCallback(() => {
    void dispatch(fetchInteractionHistory({ type: selectedType, page, pageSize: 20 }));
  }, [dispatch, page, selectedType]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSelectType = (type?: InteractionType) => {
    setSelectedType(type);
    setPage(1);
  };

  const handleComplete = async (itemId: string, outcome: Outcome) => {
    const res = await dispatch(
      recordRecommendationInteraction({ itemId, type: "complete", outcome }),
    );
    if (recordRecommendationInteraction.fulfilled.match(res)) {
      load();
    }
  };

  return (
    <HistoryView
      historyState={historyState}
      selectedType={selectedType}
      page={page}
      busyItemId={busyItemId}
      hideCompletedApps={hideCompletedApps}
      onSelectType={handleSelectType}
      onToggleHideCompleted={setHideCompletedApps}
      onPageChange={setPage}
      onComplete={(itemId, outcome) => void handleComplete(itemId, outcome)}
      onRetry={load}
    />
  );
}
