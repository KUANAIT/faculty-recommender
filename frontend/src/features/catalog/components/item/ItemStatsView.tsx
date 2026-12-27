import { lazy, Suspense } from "react";
import type { ItemStatistics } from "@/shared/types";
import { Card, EmptyState, Skeleton } from "@/shared/ui";

// Recharts (~360 kB) loads only when this tab is opened for an item with trend data.
const ItemViewsChart = lazy(() => import("../ItemViewsChart"));

/** Statistics tab: activity counters and views per month. */
export function ItemStatsView({ stats }: { stats: ItemStatistics }) {
  const chart = stats.chart || stats.history || [];
  const viewsCount = stats.cachedCounters?.views ?? stats.funnel?.views ?? stats.views ?? 0;
  const savesCount = stats.cachedCounters?.saves ?? stats.funnel?.saves ?? stats.saves ?? 0;
  const appliesCount =
    stats.cachedCounters?.applications ?? stats.funnel?.applications ?? stats.applies ?? 0;
  const avgRatingVal =
    stats.rating?.average ?? stats.cachedCounters?.avgRating ?? stats.avgRating ?? 0;

  return (
    <div className="grid content-start gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,.5fr)]">
      <Card className="p-6">
        <h2 className="font-bold text-slate-900">Engagement over time</h2>
        <div className="mt-5 h-64">
          {chart.length ? (
            <Suspense fallback={<Skeleton className="h-full" />}>
              <ItemViewsChart data={chart} />
            </Suspense>
          ) : (
            <EmptyState
              title="No trend data yet"
              description="Views will be charted as activity is recorded."
            />
          )}
        </div>
      </Card>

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
    </div>
  );
}
