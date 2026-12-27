import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { InteractionType, Outcome } from "@/shared/types";
import { readOption, readPage, toSearchParams } from "@/shared/utils";
import { HistoryView } from "../components/HistoryView";
import {
  fetchInteractionHistory,
  recordRecommendationInteraction,
  selectInteractionHistory,
  selectRecommendationBusyId,
} from "../model/recommendationsSlice";

const TYPES: readonly InteractionType[] = ["view", "save", "apply", "complete", "rate"];

export function HistoryContainer() {
  const dispatch = useFeatureDispatch();
  const historyState = useFeatureSelector(selectInteractionHistory);
  const busyItemId = useFeatureSelector(selectRecommendationBusyId);

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedType = readOption(searchParams, "type", TYPES);
  const page = readPage(searchParams);
  const pendingOnly = searchParams.get("pending") === "true";

  const load = useAbortableRequest(
    useCallback(
      () => dispatch(fetchInteractionHistory({ type: selectedType, page, pageSize: 20 })),
      [dispatch, page, selectedType],
    ),
  );

  const showPage = (next: number) =>
    setSearchParams(
      toSearchParams({ type: selectedType, pending: pendingOnly, page: next > 1 ? next : undefined }),
    );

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
      hideCompletedApps={pendingOnly}
      onSelectType={(type) => setSearchParams(toSearchParams({ type }))}
      onToggleHideCompleted={(pending) =>
        setSearchParams(
          toSearchParams({ type: selectedType, pending, page: page > 1 ? page : undefined }),
          { replace: true, preventScrollReset: true },
        )
      }
      onPageChange={showPage}
      onComplete={(itemId, outcome) => void handleComplete(itemId, outcome)}
      onRetry={load}
    />
  );
}
