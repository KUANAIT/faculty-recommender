import { lazy, memo, Suspense } from "react";
import { Plus } from "lucide-react";
import type { AsyncSliceState, Item, UpsertItemRequest } from "@/shared/types";
import { AsyncStateBoundary, Button, Card, Modal, PageHeader, Skeleton } from "@/shared/ui";
import { AdminItemsGrid } from "./grid/AdminItemsGrid";

// Component-level code splitting: the 430-line editor form loads on first open of the modal.
const loadItemForm = () => import("./AdminItemForm");
const AdminItemForm = lazy(() => loadItemForm().then((m) => ({ default: m.AdminItemForm })));

export interface AdminItemsViewProps {
  listState: AsyncSliceState<Item[]>;
  modalOpen: boolean;
  editingItem: Item | null;
  saving: boolean;
  saveError: string | null;
  fieldErrors: Record<string, string[]>;
  onOpenCreate: () => void;
  onOpenEdit: (item: Item) => void;
  onCloseModal: () => void;
  onSubmitForm: (payload: UpsertItemRequest) => void;
  /** Omitted when the role may not delete; the grid then hides delete and selection. */
  onDelete?: (item: Item) => void;
  onDeleteMany?: (ids: string[]) => void;
  onRetry: () => void;
}

function FormFallback() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-24" />
    </div>
  );
}

/**
 * Pure presenter for the admin catalog: header, editor modal and the data grid.
 * The grid is memoised and owns its own filter/sort/selection state, so opening the
 * modal or typing in the form does not re-render the grid.
 */
export const AdminItemsView = memo(function AdminItemsView({
  listState,
  modalOpen,
  editingItem,
  saving,
  saveError,
  fieldErrors,
  onOpenCreate,
  onOpenEdit,
  onCloseModal,
  onSubmitForm,
  onDelete,
  onDeleteMany,
  onRetry,
}: AdminItemsViewProps) {
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Catalog items"
        description="Maintain the opportunities in the faculty catalog."
        actions={
          // Warm the editor chunk while the pointer moves to the button.
          <Button onClick={onOpenCreate} onPointerEnter={() => void loadItemForm()}>
            <Plus className="size-4" />
            New item
          </Button>
        }
      />

      <Modal
        open={modalOpen}
        title={editingItem ? "Edit catalog item" : "Add catalog item"}
        onClose={onCloseModal}
      >
        <Suspense fallback={<FormFallback />}>
          <AdminItemForm
            initialItem={editingItem}
            busy={saving}
            error={saveError}
            fieldErrors={fieldErrors}
            onSubmit={onSubmitForm}
            onCancel={onCloseModal}
          />
        </Suspense>
      </Modal>

      <AsyncStateBoundary
        status={listState.status}
        error={listState.error}
        onRetry={onRetry}
        isEmpty={listState.data.length === 0}
        emptyTitle="No catalog items"
        emptyDescription="Add opportunities to populate the recommender catalog."
      >
        <Card className="overflow-hidden">
          <AdminItemsGrid
            items={listState.data}
            onEdit={onOpenEdit}
            onDelete={onDelete}
            onDeleteMany={onDeleteMany}
          />
        </Card>
      </AsyncStateBoundary>
    </div>
  );
});
