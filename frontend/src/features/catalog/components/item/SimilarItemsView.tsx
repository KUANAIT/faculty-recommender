import { Link, useLocation } from "react-router";
import type { Item } from "@/shared/types";
import { Card, ItemIcon } from "@/shared/ui";
import { itemTitle } from "@/shared/utils";

/** Similar tab. Links keep the original way back: the list, not the previous item. */
export function SimilarItemsView({ items }: { items: Item[] }) {
  const { state } = useLocation();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((entry) => (
        <Link to={`/items/${entry.id}`} state={state} key={entry.id}>
          <Card className="h-full p-5 transition hover:border-teal-200">
            <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <ItemIcon type={entry.type} />
            </span>
            <h2 className="mt-4 font-bold text-slate-900">{itemTitle(entry)}</h2>
            <p className="mt-2 line-clamp-2 text-sm text-slate-500">{entry.description}</p>
          </Card>
        </Link>
      ))}
    </div>
  );
}
