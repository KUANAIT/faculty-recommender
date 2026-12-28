import { memo } from "react";
import { Plus } from "lucide-react";
import type { AsyncSliceState, Item } from "@/shared/types";
import { AsyncStateBoundary, Button, Card, PageHeader } from "@/shared/ui";
import { AdminItemsGrid } from "./grid/AdminItemsGrid";
import { loadItemForm } from "./loadItemForm";

export interface AdminItemsViewProps {
  listState: AsyncSliceState<Item[]>;
  onOpenCreate: () => void;
  onOpenEdit: (item: Item) => void;
  /** Omitted when the role may not delete; the grid then hides delete and selection. */
  onDelete?: (item: Item) => void;
  onDeleteMany?: (ids: string[]) => Promise<boolean>;
  onRetry: () => void;
}

/**
 * Pure presenter for the admin catalog: header and the data grid.
 * The grid is memoised and owns its own filter/sort/selection state. The editor is a child
 * route rendered next to this view, so opening it does not re-render the grid.
 */
export const AdminItemsView = memo(function AdminItemsView({
  listState,
  onOpenCreate,
  onOpenEdit,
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
