import { Pencil, Plus, Trash2 } from "lucide-react";
import type { AsyncSliceState, Item, UpsertItemRequest } from "@/shared/types";
import { AsyncStateBoundary, Badge, Button, Card, Modal, PageHeader } from "@/shared/ui";
import { formatType, itemTitle } from "@/shared/utils";
import { AdminItemForm } from "./AdminItemForm";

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
  onDelete: (item: Item) => void;
  onRetry: () => void;
}

/**
 * Pure presenter for admin catalog CRUD table and modal editor.
 */
export function AdminItemsView({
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
  onRetry,
}: AdminItemsViewProps) {
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Catalog items"
        description="Create, update, and remove opportunities in the faculty catalog."
        actions={
          <Button onClick={onOpenCreate}>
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
        <AdminItemForm
          initialItem={editingItem}
          busy={saving}
          error={saveError}
          fieldErrors={fieldErrors}
          onSubmit={onSubmitForm}
          onCancel={onCloseModal}
        />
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
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listState.data.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-4 font-semibold text-slate-900">{itemTitle(item)}</td>
                    <td className="px-5 py-4">
                      <Badge tone="teal">{formatType(item.type)}</Badge>
                    </td>
                    <td className="px-5 py-4 text-slate-600">{item.category}</td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => onOpenEdit(item)}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="Edit item"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          onClick={() => onDelete(item)}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label="Delete item"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </AsyncStateBoundary>
    </div>
  );
}
