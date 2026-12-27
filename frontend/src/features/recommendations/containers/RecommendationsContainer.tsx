import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { ItemType } from "@/shared/types";
import { readOption, toSearchParams } from "@/shared/utils";
import { RecommendationsView } from "../components/RecommendationsView";
import {
  fetchRecommendations,
  recordRecommendationInteraction,
  selectRecommendationBusyId,
  selectRecommendationsFeed,
  selectRecommendationsStale,
} from "../model/recommendationsSlice";

const TYPES: readonly ItemType[] = ["journal", "grant", "course", "conference"];
const LIMITS = ["5", "10", "20", "30"] as const;

/** Type and limit live in the URL; without `limit` the user's saved preference applies. */
export function RecommendationsContainer({ defaultLimit = 10 }: { defaultLimit?: number }) {
  const dispatch = useFeatureDispatch();
  const feedState = useFeatureSelector(selectRecommendationsFeed);
  const busyItemId = useFeatureSelector(selectRecommendationBusyId);
  const stale = useFeatureSelector(selectRecommendationsStale);

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedType = readOption(searchParams, "type", TYPES);
  const urlLimit = readOption(searchParams, "limit", LIMITS);
  const limit = urlLimit ? Number(urlLimit) : defaultLimit;
  const mounted = useRef(false);

  const load = useAbortableRequest(
    useCallback(
      () => dispatch(fetchRecommendations({ limit, type: selectedType })),
      [dispatch, limit, selectedType],
    ),
  );

  useEffect(() => {
    // On mount the request above has already started, but this render still sees the old status.
    // The first run is therefore skipped; later changes of the flag reload the feed.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (stale && feedState.status === "succeeded") load();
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
      onSelectType={(type) => setSearchParams(toSearchParams({ type, limit: urlLimit }))}
      onChangeLimit={(next) =>
        setSearchParams(toSearchParams({ type: selectedType, limit: next }))
      }
      onAction={handleAction}
      onRetry={load}
    />
  );
}
