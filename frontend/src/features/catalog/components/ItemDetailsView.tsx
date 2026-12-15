import { useState } from "react";
import { Link } from "react-router";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bookmark, Check, ExternalLink, Send, Star, X } from "lucide-react";
import type { Item, ItemStatistics, Outcome } from "@/shared/types";
import { Badge, Button, Card, EmptyState, ItemIcon, PageHeader } from "@/shared/ui";
import { formatDate, formatDeadline, formatType, itemTitle } from "@/shared/utils";

export interface ItemDetailsViewProps {
  item: Item;
  stats: ItemStatistics | null;
  similar: Item[];
  busy: boolean;
  onAction: (
    type: "save" | "apply" | "complete" | "rate",
    outcome?: Outcome,
    rating?: number,
  ) => void;
}

/**
 * Pure presenter for item metadata, engagement chart, outcome tracking, and similar items.
 */
export function ItemDetailsView({
  item,
  stats,
  similar,
  busy,
  onAction,
}: ItemDetailsViewProps) {
  const [hoverRating, setHoverRating] = useState<number | null>(null);

  const chart = stats?.chart || stats?.history || [];
  const fields = [
    item.journal?.quartile && ["Quartile", item.journal.quartile],
    item.journal?.publisher && ["Publisher", item.journal.publisher],
    item.journal?.issn && ["ISSN", item.journal.issn],
    item.journal?.reviewWeeks != null && ["Review time", `${item.journal.reviewWeeks} weeks`],
    item.journal?.openAccess != null && ["Open access", item.journal.openAccess ? "Yes" : "No"],
    item.grant?.funder && ["Funder", item.grant.funder],
    item.grant?.fundingAmount != null && [
      "Funding amount",
      `$${Number(item.grant.fundingAmount).toLocaleString()}`,
    ],
    item.grant?.durationMonths != null && [
      "Duration",
      `${item.grant.durationMonths} months`,
    ],
    item.course?.provider && ["Provider", item.course.provider],
    item.course?.hours != null && ["Duration", `${item.course.hours} hours`],
    item.course?.format && ["Format", item.course.format],
    item.conference?.location && ["Location", item.conference.location],
    item.conference?.startDate && ["Conference date", formatDate(item.conference.startDate)],
    item.conference?.scopusIndexed != null && [
      "Scopus indexed",
      item.conference.scopusIndexed ? "Yes" : "No",
    ],
    item.cost != null && ["Cost", item.cost === 0 ? "Free" : `$${item.cost.toLocaleString()}`],
  ].filter(Boolean) as Array<[string, string | number]>;

  const eligibilityText =
    typeof item.eligibility === "string"
      ? item.eligibility
      : item.eligibility
        ? [
            item.eligibility.minPosition &&
              `Minimum position: ${formatType(item.eligibility.minPosition)}`,
            item.eligibility.minYearsOfExperience != null &&
              `${item.eligibility.minYearsOfExperience}+ years experience`,
          ]
            .filter(Boolean)
            .join(" • ")
        : "";

  const viewsCount = stats?.cachedCounters?.views ?? stats?.funnel?.views ?? stats?.views ?? 0;
  const savesCount = stats?.cachedCounters?.saves ?? stats?.funnel?.saves ?? stats?.saves ?? 0;
  const appliesCount =
    stats?.cachedCounters?.applications ?? stats?.funnel?.applications ?? stats?.applies ?? 0;
  const avgRatingVal =
    stats?.rating?.average ?? stats?.cachedCounters?.avgRating ?? stats?.avgRating ?? 0;

  return (
    <div>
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,.5fr)]">
        <div className="grid gap-6">
          <Card className="p-6">
            <div className="mb-6 flex flex-wrap gap-2">
              <Badge tone="teal">
                <ItemIcon type={item.type} className="mr-1.5 size-3.5" />
                {formatType(item.type)}
              </Badge>
              {item.category && <Badge>{item.category}</Badge>}
              <Badge tone={item.deadline ? "amber" : "slate"}>
                {formatDeadline(item.deadline, {
                  prefix: "Deadline ",
                  rollingLabel: "Rolling submission",
                })}
              </Badge>
            </div>

            {fields.length > 0 && (
              <div className="grid gap-4 border-y border-slate-100 py-5 sm:grid-cols-2 lg:grid-cols-3">
                {fields.map(([label, value]) => (
                  <div key={label}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {label}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800">{value}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6">
              <h2 className="font-bold text-slate-900">KPI impact</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {item.kpiImpacts && item.kpiImpacts.length > 0 ? (
                  item.kpiImpacts.map((k) => (
                    <Badge tone="blue" key={k.name}>
                      {k.name} +{k.value}
                    </Badge>
                  ))
                ) : item.kpis && item.kpis.length > 0 ? (
                  item.kpis.map((k) => (
                    <Badge tone="blue" key={k}>
                      {k}
                    </Badge>
                  ))
                ) : (
                  <span className="text-sm text-slate-400">No KPI impact data available.</span>
                )}
              </div>
            </div>

            {eligibilityText && (
              <div className="mt-6">
                <h2 className="font-bold text-slate-900">Eligibility</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{eligibilityText}</p>
              </div>
            )}

            {item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-700"
              >
                Visit official page <ExternalLink className="size-4" />
              </a>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-bold text-slate-900">Engagement over time</h2>
            <div className="mt-5 h-64">
              {chart.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chart}>
                    <defs>
                      <linearGradient id="views" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0f766e" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="views"
                      stroke="#0f766e"
                      fill="url(#views)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState
                  title="No trend data yet"
                  description="Views will be charted as activity is recorded."
                />
              )}
            </div>
          </Card>
        </div>

        <aside className="grid content-start gap-6">
          <Card className="p-6">
            <h2 className="font-bold text-slate-900">Community activity</h2>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {[
                ["Views", viewsCount],
                ["Saves", savesCount],
                ["Applies", appliesCount],
                ["Avg. rating", avgRatingVal ? avgRatingVal.toFixed(1) : "—"],
              ].map(([label, value]) => (
                <div className="rounded-xl bg-slate-50 p-4" key={label}>
                  <p className="text-2xl font-bold text-slate-900">{value}</p>
                  <p className="mt-1 text-xs text-slate-500">{label}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="font-bold text-slate-900">Track your outcome</h2>
            {item.isCompleted ? (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                  <Check className="size-4" />
                  Status:{" "}
                  {item.userOutcome === "success"
                    ? "Success (KPI points applied)"
                    : "Not successful"}
                </div>
                <p className="mt-1 text-xs text-emerald-700">
                  You have already recorded the outcome for this opportunity.
                </p>
              </div>
            ) : item.isApplied ? (
              <>
                <p className="mt-1 text-sm text-slate-500">
                  You have submitted to this opportunity. Once accepted or finished, record your
                  result below:
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button
                    disabled={busy}
                    onClick={() => onAction("complete", "success")}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="size-4" />
                    Success
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => onAction("complete", "fail")}
                  >
                    <X className="size-4 text-red-500" />
                    Not successful
                  </Button>
                </div>
              </>
            ) : (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                Submit an application via the <strong>Apply</strong> button above before recording an
                outcome.
              </div>
            )}

            <div className="mt-5 border-t border-slate-100 pt-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Rate this item</p>
                {item.userRating ? (
                  <span className="text-xs font-bold text-amber-600">
                    Your rating: {item.userRating} / 5 ★
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">Click to rate</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => {
                  const isFilled = (hoverRating ?? item.userRating ?? 0) >= n;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={busy}
                      onMouseEnter={() => setHoverRating(n)}
                      onMouseLeave={() => setHoverRating(null)}
                      onClick={() => onAction("rate", undefined, n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-1 transition hover:scale-125"
                    >
                      <Star
                        className={`size-6 transition ${
                          isFilled
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300 hover:text-amber-300"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <div className="mt-8">
        <h2 className="mb-4 text-xl font-bold text-slate-900">Similar opportunities</h2>
        {similar.length ? (
          <div className="flex snap-x gap-4 overflow-x-auto pb-3">
            {similar.map((entry) => (
              <Link
                to={`/items/${entry.id}`}
                key={entry.id}
                className="min-w-[280px] max-w-[320px] snap-start"
              >
                <Card className="h-full p-5 transition hover:border-teal-200">
                  <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
                    <ItemIcon type={entry.type} />
                  </span>
                  <h3 className="mt-4 font-bold text-slate-900">{itemTitle(entry)}</h3>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-500">{entry.description}</p>
                </Card>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No similar items found.</p>
        )}
      </div>
    </div>
  );
}
