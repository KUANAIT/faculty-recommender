import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import type { Item } from "@/shared/types";
import { Badge, Card, ItemIcon } from "@/shared/ui";
import { formatDeadline, formatType, itemTitle } from "@/shared/utils";

export function CatalogGrid({ items }: { items: Item[] }) {
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <Link to={`/items/${item.id}`} key={item.id}>
          <Card className="group flex flex-col gap-4 p-4 transition hover:border-teal-200 hover:shadow-sm sm:flex-row sm:items-center">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <ItemIcon type={item.type} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-slate-900 group-hover:text-teal-700">
                  {itemTitle(item)}
                </h3>
                <Badge tone="teal">{formatType(item.type)}</Badge>
                {item.quartile && <Badge tone="blue">{item.quartile}</Badge>}
              </div>
              <p className="line-clamp-1 text-sm text-slate-500">
                {item.description || item.category || "Academic opportunity"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-6 text-xs text-slate-500">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Category
                </span>
                {item.category || "General"}
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Deadline
                </span>
                {formatDeadline(item.deadline)}
              </div>
              <ChevronRight className="size-5 text-slate-300 group-hover:text-teal-600" />
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
