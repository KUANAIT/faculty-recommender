import { Plus } from "lucide-react";
import type { AsyncSliceState, Item, UpsertItemRequest } from "@/shared/types";
import { AsyncStateBoundary, Button, Card, Modal, PageHeader } from "@/shared/ui";
import { AdminItemForm } from "./AdminItemForm";
import { AdminItemsGrid } from "./grid/AdminItemsGrid.baseline";
import type { GridFilters, SortState } from "./grid/gridModel";

/**
 * INITIAL VERSION (Assignment 2 baseline). The editor form is imported eagerly and the
 * grid is a plain child, so any state change in the page re-renders every row.
 */
export interface AdminItemsViewProps {
  listState: AsyncSliceState<Item[]>;
  modalOpen: boolean;
  editingItem: Item | null;
  saving: boolean;
  saveError: string | null;
  fieldErrors: Record<string, string[]>;
  filters: GridFilters;
  sort: SortState;
  selectedIds: string[];
  onFiltersChange: (filters: GridFilters) => void;
  onSortChange: (sort: SortState) => void;
  onSelectedChange: (ids: string[]) => void;
  onOpenCreate: () => void;
  onOpenEdit: (item: Item) => void;
  onCloseModal: () => void;
  onSubmitForm: (payload: UpsertItemRequest) => void;
  onDelete: (item: Item) => void;
  onDeleteMany: (ids: string[]) => void;
  onRetry: () => void;
}

export function AdminItemsView(props: AdminItemsViewProps) {
  const { listState, modalOpen, editingItem } = props;
  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Catalog items"
        description="Create, update, and remove opportunities in the faculty catalog."
        actions={
          <Button onClick={props.onOpenCreate}>
            <Plus className="size-4" />
            New item
          </Button>
        }
      />

      <Modal
        open={modalOpen}
        title={editingItem ? "Edit catalog item" : "Add catalog item"}
        onClose={props.onCloseModal}
      >
        <AdminItemForm
          initialItem={editingItem}
          busy={props.saving}
          error={props.saveError}
          fieldErrors={props.fieldErrors}
          onSubmit={props.onSubmitForm}
          onCancel={props.onCloseModal}
        />
      </Modal>

      <AsyncStateBoundary
        status={listState.status}
        error={listState.error}
        onRetry={props.onRetry}
        isEmpty={listState.data.length === 0}
        emptyTitle="No catalog items"
        emptyDescription="Add opportunities to populate the recommender catalog."
      >
        <Card className="overflow-hidden">
          <AdminItemsGrid
            items={listState.data}
            filters={props.filters}
            sort={props.sort}
            selectedIds={props.selectedIds}
            onFiltersChange={props.onFiltersChange}
            onSortChange={props.onSortChange}
            onSelectedChange={props.onSelectedChange}
            onEdit={(item) => props.onOpenEdit(item)}
            onDelete={(item) => props.onDelete(item)}
            onDeleteMany={(ids) => props.onDeleteMany(ids)}
          />
        </Card>
      </AsyncStateBoundary>
    </div>
  );
}
