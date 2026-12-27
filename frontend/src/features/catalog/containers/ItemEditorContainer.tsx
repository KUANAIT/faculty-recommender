import { lazy, Suspense, useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import type { UpsertItemRequest } from "@/shared/types";
import { EmptyState, Modal, Skeleton } from "@/shared/ui";
import { loadItemForm } from "../components/loadItemForm";
import {
  clearAdminErrors,
  saveAdminItem,
  selectAdminCatalogFieldErrors,
  selectAdminCatalogItems,
  selectAdminCatalogMutation,
} from "../model/catalogSlice";

const AdminItemForm = lazy(() => loadItemForm().then((m) => ({ default: m.AdminItemForm })));

function FormFallback() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-24" />
    </div>
  );
}

/** Child route /admin/items/new and /admin/items/:id/edit: the editor opens from a link too. */
export function ItemEditorContainer() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const dispatch = useFeatureDispatch();
  const list = useFeatureSelector(selectAdminCatalogItems);
  const mutation = useFeatureSelector(selectAdminCatalogMutation);
  const fieldErrors = useFeatureSelector(selectAdminCatalogFieldErrors);

  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    dispatch(clearAdminErrors());
    return () => {
      open.current = false;
    };
  }, [dispatch, id]);

  const fromList = Boolean((state as { fromList?: boolean } | null)?.fromList);
  const close = useCallback(() => {
    if (fromList) void navigate(-1);
    else void navigate("..", { replace: true, preventScrollReset: true });
  }, [fromList, navigate]);

  const submit = async (payload: UpsertItemRequest) => {
    const action = await dispatch(saveAdminItem({ id, payload }));
    // The user may have closed the editor or gone elsewhere while the request was running.
    if (saveAdminItem.fulfilled.match(action) && open.current) close();
  };

  const item = id ? list.data.find((candidate) => candidate.id === id) : null;
  const loading = Boolean(id) && (list.status === "idle" || list.status === "loading");

  return (
    <Modal open title={id ? "Edit catalog item" : "Add catalog item"} onClose={close}>
      {loading ? (
        <FormFallback />
      ) : item === undefined ? (
        <EmptyState
          title={list.status === "failed" ? "Could not load the item" : "Item not found"}
          description={list.error ?? "It may have been deleted. Close this window to see the list."}
        />
      ) : (
        <Suspense fallback={<FormFallback />}>
          <AdminItemForm
            key={id ?? "new"}
            initialItem={item}
            busy={mutation.status === "loading"}
            error={mutation.error}
            fieldErrors={fieldErrors}
            onSubmit={(payload) => void submit(payload)}
            onCancel={close}
          />
        </Suspense>
      )}
    </Modal>
  );
}
