import { useCallback, useEffect } from "react";
import { useParams } from "react-router";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { Outcome } from "@/shared/types";
import { AsyncStateBoundary } from "@/shared/ui";
import { ItemDetailsView } from "../components/ItemDetailsView";
import {
  fetchItemDetails,
  recordCatalogInteraction,
  selectCatalogInteractionBusy,
  selectItemDetails,
} from "../model/catalogSlice";

export function ItemDetailsContainer() {
  const { id = "" } = useParams();
  const dispatch = useFeatureDispatch();
  const details = useFeatureSelector(selectItemDetails);
  const busy = useFeatureSelector(selectCatalogInteractionBusy);

  const load = useCallback(() => {
    if (!id) return;
    void dispatch(fetchItemDetails(id));
  }, [dispatch, id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = (
    type: "save" | "apply" | "complete" | "rate",
    outcome?: Outcome,
    rating?: number,
  ) => {
    if (!id) return;
    void dispatch(recordCatalogInteraction({ itemId: id, type, outcome, rating }));
  };

  return (
    <AsyncStateBoundary
      status={details.status}
      error={details.error}
      onRetry={load}
      isEmpty={!details.data.item}
      emptyTitle="Item not found"
      emptyDescription="The requested opportunity could not be found."
    >
      {details.data.item && (
        <ItemDetailsView
          item={details.data.item}
          stats={details.data.stats}
          similar={details.data.similar}
          busy={busy}
          onAction={handleAction}
        />
      )}
    </AsyncStateBoundary>
  );
}
