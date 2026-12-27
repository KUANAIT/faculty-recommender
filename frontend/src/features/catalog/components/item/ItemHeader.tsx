import { ArrowLeft, Bookmark, Check, Send } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router";
import type { ReturnState } from "@/shared/hooks";
import type { Item, Outcome } from "@/shared/types";
import { Button, PageHeader } from "@/shared/ui";
import { formatType, itemTitle } from "@/shared/utils";

export type ItemActionHandler = (
  type: "save" | "apply" | "complete" | "rate",
  outcome?: Outcome,
  rating?: number,
) => void;

const RETURN_LABELS: Record<string, string> = {
  "/": "dashboard",
  "/catalog": "catalog",
  "/history": "history",
  "/recommendations": "recommendations",
};

const TABS = [
  { to: ".", label: "Overview", end: true },
  { to: "stats", label: "Statistics" },
  { to: "similar", label: "Similar" },
];

/** Shared part of all item tabs: way back, title, actions and tab links. */
export function ItemHeader({
  item,
  busy,
  onAction,
}: {
  item: Item;
  busy: boolean;
  onAction: ItemActionHandler;
}) {
  // Tabs pass the state on, so the way back survives moving between them.
  const { state } = useLocation();
  const from = (state as ReturnState | null)?.from ?? "/catalog";

  return (
    <>
      <Link
        to={from}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-teal-700"
      >
        <ArrowLeft className="size-4" />
        Back to {RETURN_LABELS[from.split("?")[0]] ?? "catalog"}
      </Link>
      <PageHeader
        eyebrow={`${formatType(item.type)} details`}
        title={itemTitle(item)}
        description={item.description}
        actions={
          <>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => onAction("save")}
              className={
                item.isSaved
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : ""
              }
            >
              <Bookmark
                className={`size-4 ${item.isSaved ? "fill-amber-500 text-amber-500" : ""}`}
              />
              {item.isSaved ? "Saved" : "Save"}
            </Button>
            <Button
              disabled={busy || item.isApplied || item.isCompleted}
              onClick={() => onAction("apply")}
              className={
                item.isApplied || item.isCompleted
                  ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500 opacity-75 shadow-none hover:bg-slate-100"
                  : ""
              }
            >
              {item.isCompleted ? (
                <>
                  <Check className="size-4 text-emerald-600" />
                  Completed ✓
                </>
              ) : item.isApplied ? (
                <>
                  <Check className="size-4 text-teal-600" />
                  Applied ✓
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  Apply
                </>
              )}
            </Button>
          </>
        }
      />
      <nav aria-label="Item sections" className="mb-6 flex gap-6 border-b border-slate-200">
        {TABS.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            state={state}
            preventScrollReset
            className={({ isActive }) =>
              `-mb-px border-b-2 pb-3 text-sm font-semibold transition ${
                isActive
                  ? "border-teal-700 text-teal-800"
                  : "border-transparent text-slate-500 hover:text-slate-900"
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
