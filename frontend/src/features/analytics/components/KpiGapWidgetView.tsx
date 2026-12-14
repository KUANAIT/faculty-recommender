import { ArrowRight, Target } from "lucide-react";
import { Link } from "react-router";
import type { AsyncSliceState, KpiGapResponse } from "@/shared/types";
import { AsyncStateBoundary, Badge, Card, EmptyState, Progress } from "@/shared/ui";
import { formatKpiLabel } from "@/shared/utils";

export interface KpiGapWidgetViewProps {
  kpiGapState: AsyncSliceState<KpiGapResponse | null>;
  onRetry: () => void;
}

/**
 * Pure presenter displaying current-year KPI targets, gaps, and catalog shortcuts.
 */
export function KpiGapWidgetView({ kpiGapState, onRetry }: KpiGapWidgetViewProps) {
  const gaps = kpiGapState.data?.lines || [];
  const gapHint = kpiGapState.data?.hint;
  const unmetGaps = gaps.filter((gap) => !gap.met);

  return (
    <div className="mb-8">
      <AsyncStateBoundary
        status={kpiGapState.status}
        error={kpiGapState.error}
        onRetry={onRetry}
      >
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700">
                <Target className="size-5" />
              </span>
              <div>
                <h2 className="font-bold text-slate-900">Your KPI gap</h2>
                <p className="text-xs text-slate-500">
                  Current year performance against your norm
                </p>
              </div>
            </div>
            <Badge tone={unmetGaps.length > 0 ? "amber" : "teal"}>
              {gaps.filter((g) => g.met).length} of {gaps.length} met
            </Badge>
          </div>

          {gaps.length > 0 ? (
            <div className="grid gap-x-10 gap-y-6 p-6 md:grid-cols-2">
              {gaps.map((gap) => {
                const target = gap.norm ?? gap.target ?? 0;
                const met = gap.met ?? gap.actual >= target;
                const title = gap.name || gap.description || gap.kpi;

                return (
                  <div key={gap.kpi || title}>
                    <div className="mb-2.5 flex items-end justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {met ? "Target achieved" : `${Math.max(0, target - gap.actual)} remaining`}
                        </p>
                      </div>
                      <p className="text-sm">
                        <strong className={met ? "text-teal-700" : "text-red-600"}>
                          {gap.actual}
                        </strong>
                        <span className="text-slate-400"> / {target}</span>
                      </p>
                    </div>
                    <Progress value={target ? (gap.actual / target) * 100 : 0} danger={!met} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No KPI data available"
              description="Your progress will appear once KPI data is available."
            />
          )}

          {unmetGaps.length > 0 ? (
            <div className="flex flex-col gap-3 border-t border-slate-100 bg-teal-50/50 px-6 py-4 text-xs text-teal-950">
              <div className="flex items-center gap-2">
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-teal-600" />
                <span>
                  <strong>Recommendation note:</strong> You have {unmetGaps.length} open KPI{" "}
                  {unmetGaps.length === 1 ? "gap" : "gaps"}. Recommended focus:{" "}
                  <span className="font-semibold text-teal-800">
                    {unmetGaps.map((g) => formatKpiLabel(g.kpi)).join(", ")}
                  </span>
                  .{gapHint ? ` ${gapHint}` : ""}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-slate-500">
                  Find opportunities in catalog:
                </span>
                {unmetGaps.map((g) => {
                  const target = g.norm ?? g.target ?? 0;
                  return (
                    <Link
                      key={g.kpi}
                      to={`/catalog?kpi=${g.kpi}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-semibold text-teal-800 shadow-xs transition hover:border-teal-400 hover:bg-teal-50/70"
                    >
                      {formatKpiLabel(g.kpi)} ({g.actual}/{target})
                      <ArrowRight className="size-3 text-teal-600" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : gaps.length > 0 ? (
            <div className="border-t border-slate-100 bg-emerald-50/40 px-6 py-3 text-xs text-emerald-800">
              <span className="font-semibold">All targets achieved!</span> You have met all KPI
              norms for your position this year.
            </div>
          ) : null}
        </Card>
      </AsyncStateBoundary>
    </div>
  );
}
