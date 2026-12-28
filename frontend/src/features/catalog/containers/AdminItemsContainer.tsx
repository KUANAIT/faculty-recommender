import { useCallback } from "react";
import { Outlet, useNavigate } from "react-router";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector, usePermissions } from "@/shared/hooks";
import type { Item } from "@/shared/types";
import { useConfirm } from "@/shared/ui";
import { itemTitle } from "@/shared/utils";
import { AdminItemsView } from "../components/AdminItemsView";
import {
  deleteAdminItem,
  fetchAdminItems,
  selectAdminCatalogItems,
} from "../model/catalogSlice";

/** Lets the editor close with Back instead of adding one more history entry. */
export const OPENED_FROM_LIST = { fromList: true };

/**
 * Layout route /admin/items. The editor (new, :id/edit) renders in the Outlet above the grid,
 * which stays mounted with its filters, selection and scroll position. Every handler passed down is a stable useCallback reference so the
 * memoised view and grid can skip renders; grid state (filters, sort, selection) lives in
 * the grid itself rather than here.
 */
export function AdminItemsContainer() {
  const dispatch = useFeatureDispatch();
  const { can } = usePermissions();
  const canDelete = can("items:delete");
  const listState = useFeatureSelector(selectAdminCatalogItems);

  const navigate = useNavigate();
  const { confirm, dialog } = useConfirm();

  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchAdminItems()), [dispatch]),
  );

  const openCreate = useCallback(
    () => void navigate("new", { state: OPENED_FROM_LIST, preventScrollReset: true }),
    [navigate],
  );
  const openEdit = useCallback(
    (item: Item) =>
      void navigate(`${item.id}/edit`, { state: OPENED_FROM_LIST, preventScrollReset: true }),
    [navigate],
  );

  const handleDelete = useCallback(
    async (item: Item) => {
      const confirmed = await confirm({
        title: "Delete item",
        message: `“${itemTitle(item)}” will be removed from the catalog. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      });
      if (confirmed) void dispatch(deleteAdminItem(item.id));
    },
    [confirm, dispatch],
  );

  const handleDeleteMany = useCallback(
    async (ids: string[]) => {
      const count = ids.length === 1 ? "1 item" : `${ids.length} items`;
      const confirmed = await confirm({
        title: `Delete ${count}`,
        message: `${count} will be removed from the catalog. This cannot be undone.`,
        confirmLabel: "Delete",
        danger: true,
      });
      if (confirmed) ids.forEach((id) => void dispatch(deleteAdminItem(id)));
      return confirmed;
    },
    [confirm, dispatch],
  );

  return (
    <>
      <AdminItemsView
        listState={listState}
        onOpenCreate={openCreate}
        onOpenEdit={openEdit}
        onDelete={canDelete ? handleDelete : undefined}
        onDeleteMany={canDelete ? handleDeleteMany : undefined}
        onRetry={load}
      />
      {dialog}
      <Outlet />
    </>
  );
}
