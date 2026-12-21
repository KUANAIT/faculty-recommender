import { Activity, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  AsyncSliceState,
  EvaluationMetrics,
  EvaluationResult,
  RebuildResult,
} from "@/shared/types";
import { Button, Card, Input, PageHeader } from "@/shared/ui";

export interface AdminRecommenderViewProps {
  k: number;
  rebuildState: AsyncSliceState<RebuildResult | null>;
  evaluationState: AsyncSliceState<EvaluationResult | null>;
  onChangeK: (k: number) => void;
  onRebuild: () => void;
  onEvaluate: () => void;
}

function normalizeEval(data: EvaluationResult | null) {
  if (!data) return { cf: null, popular: null };
  return {
    cf: (data.collaborativeFiltering || data.cf || null) as EvaluationMetrics | null,
    popular: (data.popularBaseline || data.popular || null) as EvaluationMetrics | null,
  };
}

/**
 * Pure presenter for admin recommender rebuild and offline strategy comparison.
 */
export function AdminRecommenderView({
  k,
  rebuildState,
  evaluationState,
  onChangeK,
  onRebuild,
  onEvaluate,
}: AdminRecommenderViewProps) {
  const rebuildBusy = rebuildState.status === "loading";
  const evaluateBusy = evaluationState.status === "loading";
  const anyBusy = rebuildBusy || evaluateBusy;

  const rebuild = rebuildState.data;
  const metrics = normalizeEval(evaluationState.data);
  const chartData =
    metrics.cf && metrics.popular
      ? [
          { metric: `P@${k}`, CF: metrics.cf.precision, Popular: metrics.popular.precision },
          { metric: `R@${k}`, CF: metrics.cf.recall, Popular: metrics.popular.recall },
          { metric: `NDCG@${k}`, CF: metrics.cf.ndcg, Popular: metrics.popular.ndcg },
        ]
      : [];

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Recommender operations"
        description="Rebuild item similarities and compare collaborative filtering against the popularity baseline."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <RefreshCw className="size-5" />
          </span>
          <h2 className="mt-5 text-lg font-bold text-slate-900">Rebuild similarities</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Recalculate item-to-item similarity pairs from the latest interaction data.
          </p>
          <Button className="mt-5" onClick={onRebuild} disabled={anyBusy}>
            <RefreshCw className={`size-4 ${rebuildBusy ? "animate-spin" : ""}`} />
            {rebuildBusy ? "Rebuilding…" : "Rebuild similarities"}
          </Button>
          {rebuildState.error && (
            <p className="mt-3 text-xs text-red-600">{rebuildState.error}</p>
          )}
          {rebuild && (
            <div className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-5">
              {[
                ["Items", rebuild.items],
                ["Pairs", rebuild.pairs],
                ["Duration", `${rebuild.durationMs} ms`],
              ].map(([name, value]) => (
                <div key={name} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-lg font-bold text-slate-900">{value}</p>
                  <p className="text-xs text-slate-500">{name}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-700">
            <Activity className="size-5" />
          </span>
          <h2 className="mt-5 text-lg font-bold text-slate-900">Evaluate quality</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Measure ranking quality at K for both recommendation strategies.
          </p>
          <div className="mt-5 flex gap-2">
            <Input
              className="max-w-28"
              type="number"
              min="1"
              max="100"
              value={k}
              onChange={(e) => onChangeK(Number(e.target.value))}
            />
            <Button onClick={onEvaluate} disabled={anyBusy}>
              {evaluateBusy ? "Evaluating…" : "Evaluate"}
            </Button>
          </div>
          {evaluationState.error && (
            <p className="mt-3 text-xs text-red-600">{evaluationState.error}</p>
          )}
        </Card>
      </div>

      {chartData.length > 0 && (
        <Card className="mt-6 p-6">
          <h2 className="font-bold text-slate-900">Strategy comparison</h2>
          <div className="mt-5 grid gap-6 xl:grid-cols-[1fr_1.3fr]">
            <div className="overflow-hidden rounded-xl border border-slate-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Metric</th>
                    <th className="px-4 py-3">CF</th>
                    <th className="px-4 py-3">Popular</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chartData.map((row) => (
                    <tr key={row.metric}>
                      <td className="px-4 py-3 font-semibold">{row.metric}</td>
                      <td className="px-4 py-3">{row.CF.toFixed(3)}</td>
                      <td className="px-4 py-3">{row.Popular.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="metric" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="CF" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Popular" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
