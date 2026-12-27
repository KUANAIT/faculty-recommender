import { useCallback } from "react";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { AsyncStateBoundary } from "@/shared/ui";
import { ItemOverviewView } from "../components/item/ItemOverviewView";
import { ItemStatsView } from "../components/item/ItemStatsView";
import { SimilarItemsView } from "../components/item/SimilarItemsView";
import {
  fetchItemStats,
  fetchSimilarItems,
  selectItemStats,
  selectSimilarItems,
} from "../model/catalogSlice";
import { useItemOutlet } from "./ItemLayoutContainer";

export function ItemOverviewContainer() {
  const { item, busy, onAction } = useItemOutlet();
  return <ItemOverviewView key={item.id} item={item} busy={busy} onAction={onAction} />;
}

export function ItemStatsContainer() {
  const { id } = useItemOutlet().item;
  const dispatch = useFeatureDispatch();
  const { data: stats, status, error } = useFeatureSelector(selectItemStats);
  const load = useAbortableRequest(useCallback(() => dispatch(fetchItemStats(id)), [dispatch, id]));
  const current = stats?.itemId === id;

  return (
    <AsyncStateBoundary
      status={status === "succeeded" && !current ? "loading" : status}
      refreshing={status === "loading" && current}
      error={error}
      onRetry={load}
    >
      {stats && <ItemStatsView stats={stats} />}
    </AsyncStateBoundary>
  );
}

export function ItemSimilarContainer() {
  const { id } = useItemOutlet().item;
  const dispatch = useFeatureDispatch();
  const { data: similar, status, error } = useFeatureSelector(selectSimilarItems);
  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchSimilarItems(id)), [dispatch, id]),
  );
  const current = similar?.itemId === id;

  return (
    <AsyncStateBoundary
      status={status === "succeeded" && !current ? "loading" : status}
      refreshing={status === "loading" && current}
      error={error}
      onRetry={load}
      isEmpty={similar?.items.length === 0}
      emptyTitle="No similar items found"
      emptyDescription="Similar items appear when enough people have used this one."
    >
      {similar && <SimilarItemsView items={similar.items} />}
    </AsyncStateBoundary>
  );
}
