import { useCallback, useEffect, useState } from "react";
import { useFeatureDispatch, useFeatureSelector, usePermissions } from "@/shared/hooks";
import type { Item, UpsertItemRequest } from "@/shared/types";
import { itemTitle } from "@/shared/utils";
import { AdminItemsView } from "../components/AdminItemsView";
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
 * Admin catalog page. Every handler passed down is a stable useCallback reference so the
 * memoised view and grid can skip renders; grid state (filters, sort, selection) lives in
 * the grid itself rather than here.
 */
export function AdminItemsContainer() {
  const dispatch = useFeatureDispatch();
  const { can } = usePermissions();
  const canDelete = can("items:delete");
  const listState = useFeatureSelector(selectAdminCatalogItems);
  const mutation = useFeatureSelector(selectAdminCatalogMutation);
  const fieldErrors = useFeatureSelector(selectAdminCatalogFieldErrors);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  const load = useCallback(() => {
    void dispatch(fetchAdminItems());
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = useCallback(() => {
    dispatch(clearAdminErrors());
    setEditingItem(null);
    setModalOpen(true);
  }, [dispatch]);

  const openEdit = useCallback(
    (item: Item) => {
      dispatch(clearAdminErrors());
      setEditingItem(item);
      setModalOpen(true);
    },
    [dispatch],
  );

  const closeModal = useCallback(() => setModalOpen(false), []);

  const submitForm = useCallback(
    async (payload: UpsertItemRequest) => {
      const action = await dispatch(saveAdminItem({ id: editingItem?.id, payload }));
      if (saveAdminItem.fulfilled.match(action)) setModalOpen(false);
    },
    [dispatch, editingItem],
  );

  const handleDelete = useCallback(
    (item: Item) => {
      if (!window.confirm(`Delete “${itemTitle(item)}”?`)) return;
      void dispatch(deleteAdminItem(item.id));
    },
    [dispatch],
  );

  const handleDeleteMany = useCallback(
    (ids: string[]) => {
      if (!window.confirm(`Delete ${ids.length} items?`)) return;
      ids.forEach((id) => void dispatch(deleteAdminItem(id)));
    },
    [dispatch],
  );

  const handleSubmit = useCallback(
    (payload: UpsertItemRequest) => void submitForm(payload),
    [submitForm],
  );

  return (
    <AdminItemsView
      listState={listState}
      modalOpen={modalOpen}
      editingItem={editingItem}
      saving={mutation.status === "loading"}
      saveError={mutation.error}
      fieldErrors={fieldErrors}
      onOpenCreate={openCreate}
      onOpenEdit={openEdit}
      onCloseModal={closeModal}
      onSubmitForm={handleSubmit}
      onDelete={canDelete ? handleDelete : undefined}
      onDeleteMany={canDelete ? handleDeleteMany : undefined}
      onRetry={load}
    />
  );
}
