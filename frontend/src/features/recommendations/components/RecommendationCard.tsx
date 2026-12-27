import { ArrowRight, Bookmark, CalendarClock, Check, Send, X } from "lucide-react";
import { Link } from "react-router";
import { useReturnState } from "@/shared/hooks";
import type { Recommendation } from "@/shared/types";
import { Badge, Button, Card, ItemIcon, Progress } from "@/shared/ui";
import { formatDeadline, formatType, itemTitle, scorePercent } from "@/shared/utils";

export interface RecommendationCardProps {
  recommendation: Recommendation;
  onAction: (type: "save" | "apply" | "view") => void;
  busy?: boolean;
}

/**
 * Pure presenter card for an individual recommended opportunity.
 */
export function RecommendationCard({
  recommendation,
  onAction,
  busy,
}: RecommendationCardProps) {
  const { item, score, reason, closesKpis } = recommendation;
  const percent = scorePercent(score);
  const returnState = useReturnState();

  return (
    <Card className="flex h-full flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <ItemIcon type={item.type} />
        </span>
        <Badge tone="teal">{formatType(item.type)}</Badge>
      </div>
      <Link
        to={`/items/${item.id}`}
        state={returnState}
        className="mt-4 text-lg font-bold leading-6 text-slate-900 hover:text-teal-700"
      >
        {itemTitle(item)}
      </Link>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{reason}</p>
      <div className="mt-4">
        <div className="mb-2 flex justify-between text-xs">
          <span className="font-medium text-slate-500">Match score</span>
          <span className="font-bold text-teal-700">{percent}%</span>
        </div>
        <Progress value={percent} />
      </div>
      {closesKpis?.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {closesKpis.map((kpi) => (
            <Badge key={kpi} tone="blue">
              {kpi}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-auto pt-5">
        <p className="mb-4 flex items-center gap-2 text-xs text-slate-500">
          <CalendarClock className="size-4" />
          {formatDeadline(item.deadline, {
            prefix: "Deadline ",
            rollingLabel: "Rolling submission",
          })}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            className={`px-2 ${
              item.isSaved
                ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : ""
            }`}
            disabled={busy}
            onClick={() => onAction("save")}
          >
            <Bookmark
              className={`size-4 ${item.isSaved ? "fill-amber-500 text-amber-500" : ""}`}
            />
            <span className="hidden xl:inline">{item.isSaved ? "Saved" : "Save"}</span>
          </Button>
          <Button
            className={`px-2 ${
              item.isApplied
                ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500 opacity-75 shadow-none hover:bg-slate-100"
                : ""
            }`}
            disabled={busy || item.isApplied}
            onClick={() => onAction("apply")}
          >
            {item.isApplied ? (
              <>
                <Check className="size-4 text-teal-600" />
                <span className="hidden xl:inline">Applied</span>
              </>
            ) : (
              <>
                <Send className="size-4" />
                <span className="hidden xl:inline">Apply</span>
              </>
            )}
          </Button>
          <Button
            variant="ghost"
            className="px-2"
            disabled={busy}
            onClick={() => onAction("view")}
            title="Not interested"
          >
            <X className="size-4" />
            <span className="hidden xl:inline">Dismiss</span>
          </Button>
        </div>
        <Link
          to={`/items/${item.id}`}
          state={returnState}
          className="mt-3 flex items-center justify-center gap-1 text-xs font-semibold text-teal-700"
        >
          View details <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </Card>
  );
}
