import { useCallback, useEffect, useState } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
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

export function AdminItemsContainer() {
  const dispatch = useFeatureDispatch();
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

  const openCreate = () => {
    dispatch(clearAdminErrors());
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEdit = (item: Item) => {
    dispatch(clearAdminErrors());
    setEditingItem(item);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
  };

  const submitForm = async (payload: UpsertItemRequest) => {
    const action = await dispatch(
      saveAdminItem({ id: editingItem?.id, payload }),
    );
    if (saveAdminItem.fulfilled.match(action)) {
      setModalOpen(false);
    }
  };

  const handleDelete = (item: Item) => {
    if (!window.confirm(`Delete “${itemTitle(item)}”?`)) return;
    void dispatch(deleteAdminItem(item.id));
  };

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
      onSubmitForm={submitForm}
      onDelete={handleDelete}
      onRetry={load}
    />
  );
}
