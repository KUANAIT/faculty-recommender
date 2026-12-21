import { useEffect, useState } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { Item, UpsertItemRequest } from "@/shared/types";
import { itemTitle } from "@/shared/utils";
import { AdminItemsView } from "../components/AdminItemsView.baseline";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  type GridFilters,
  type SortState,
} from "../components/grid/gridModel";
import {
  clearAdminErrors,
  deleteAdminItem,
  fetchAdminItems,
  saveAdminItem,
  selectAdminCatalogFieldErrors,
  selectAdminCatalogItems,
  selectAdminCatalogMutation,
} from "../model/catalogSlice";

/**
 * INITIAL VERSION (Assignment 2 baseline). Grid state is lifted into the page container
 * and the handlers are recreated on every render.
 */
export function AdminItemsContainer() {
  const dispatch = useFeatureDispatch();
  const listState = useFeatureSelector(selectAdminCatalogItems);
  const mutation = useFeatureSelector(selectAdminCatalogMutation);
  const fieldErrors = useFeatureSelector(selectAdminCatalogFieldErrors);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [filters, setFilters] = useState<GridFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const load = () => {
    void dispatch(fetchAdminItems());
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitForm = async (payload: UpsertItemRequest) => {
    const action = await dispatch(saveAdminItem({ id: editingItem?.id, payload }));
    if (saveAdminItem.fulfilled.match(action)) setModalOpen(false);
  };

  return (
    <AdminItemsView
      listState={listState}
      modalOpen={modalOpen}
      editingItem={editingItem}
      saving={mutation.status === "loading"}
      saveError={mutation.error}
      fieldErrors={fieldErrors}
      filters={filters}
      sort={sort}
      selectedIds={selectedIds}
      onFiltersChange={setFilters}
      onSortChange={setSort}
      onSelectedChange={setSelectedIds}
      onOpenCreate={() => {
        dispatch(clearAdminErrors());
        setEditingItem(null);
        setModalOpen(true);
      }}
      onOpenEdit={(item) => {
        dispatch(clearAdminErrors());
        setEditingItem(item);
        setModalOpen(true);
      }}
      onCloseModal={() => setModalOpen(false)}
      onSubmitForm={(payload) => void submitForm(payload)}
      onDelete={(item) => {
        if (!window.confirm(`Delete “${itemTitle(item)}”?`)) return;
        void dispatch(deleteAdminItem(item.id));
      }}
      onDeleteMany={(ids) => {
        if (!window.confirm(`Delete ${ids.length} items?`)) return;
        ids.forEach((id) => void dispatch(deleteAdminItem(id)));
      }}
      onRetry={load}
    />
  );
}
