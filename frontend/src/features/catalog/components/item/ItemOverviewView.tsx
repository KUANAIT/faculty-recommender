import { useState } from "react";
import { Check, ExternalLink, Star, X } from "lucide-react";
import type { Item } from "@/shared/types";
import { Badge, Button, Card, ItemIcon } from "@/shared/ui";
import { formatDate, formatDeadline, formatType } from "@/shared/utils";
import type { ItemActionHandler } from "./ItemHeader";

/** Overview tab: facts about the item, outcome tracking and rating. */
export function ItemOverviewView({
  item,
  busy,
  onAction,
}: {
  item: Item;
  busy: boolean;
  onAction: ItemActionHandler;
}) {
  const [hoverRating, setHoverRating] = useState<number | null>(null);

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

  return (
    <div className="grid content-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,.5fr)]">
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
    </div>
  );
}
