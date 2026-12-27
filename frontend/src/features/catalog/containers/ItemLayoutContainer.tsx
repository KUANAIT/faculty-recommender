import { useCallback } from "react";
import { Outlet, useOutletContext, useParams } from "react-router";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { Item } from "@/shared/types";
import { AsyncStateBoundary } from "@/shared/ui";
import { ItemHeader, type ItemActionHandler } from "../components/item/ItemHeader";
import {
  fetchItem,
  recordCatalogInteraction,
  selectCatalogInteractionBusy,
  selectItem,
} from "../model/catalogSlice";

interface ItemOutletContext {
  item: Item;
  busy: boolean;
  onAction: ItemActionHandler;
}

/** Layout route /items/:id. It stays mounted while tabs change, so the item loads once. */
export function ItemLayoutContainer() {
  const { id = "" } = useParams();
  const dispatch = useFeatureDispatch();
  const { data: item, status, error } = useFeatureSelector(selectItem);
  const busy = useFeatureSelector(selectCatalogInteractionBusy);

  const load = useAbortableRequest(useCallback(() => dispatch(fetchItem(id)), [dispatch, id]));

  const onAction: ItemActionHandler = (type, outcome, rating) => {
    void dispatch(recordCatalogInteraction({ itemId: id, type, outcome, rating }));
  };

  // Until the request starts, the store still holds the previously opened item.
  const current = item?.id === id;

  return (
    <AsyncStateBoundary
      status={status === "succeeded" && !current ? "loading" : status}
      refreshing={status === "loading" && current}
      error={error}
      onRetry={load}
    >
      {item && (
        <>
          <ItemHeader item={item} busy={busy} onAction={onAction} />
          <Outlet context={{ item, busy, onAction } satisfies ItemOutletContext} />
        </>
      )}
    </AsyncStateBoundary>
  );
}

export const useItemOutlet = () => useOutletContext<ItemOutletContext>();
