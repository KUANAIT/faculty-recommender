import { useMemo } from "react";
import type { AsyncSliceState, DepartmentAnalyticsResponse } from "@/shared/types";
import { AsyncStateBoundary, Card, PageHeader, Select } from "@/shared/ui";
import { KpiChart } from "./KpiChart";
import { MetricsGrid } from "./MetricsGrid";

export interface AdminAnalyticsViewProps {
  year: number;
  analyticsState: AsyncSliceState<DepartmentAnalyticsResponse | null>;
  onChangeYear: (year: number) => void;
  onRetry: () => void;
}

/**
 * Pure presenter composing summary metrics, compliance bar chart, and department table.
 */
export function AdminAnalyticsView({
  year,
  analyticsState,
  onChangeYear,
  onRetry,
}: AdminAnalyticsViewProps) {
  const yearNow = new Date().getFullYear();
  const departments = analyticsState.data?.departments || [];
  const university = analyticsState.data?.university || null;

  const kpis = useMemo(
    () => Array.from(new Set(departments.flatMap((d) => d.kpis?.map((k) => k.name) || []))),
    [departments],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Administration"
        title="Department analytics"
        description="Compare the share of faculty meeting KPI norms across departments."
        actions={
          <Select value={year} onChange={(e) => onChangeYear(Number(e.target.value))}>
            {Array.from({ length: 6 }, (_, i) => yearNow - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        }
      />

      <AsyncStateBoundary
        status={analyticsState.status}
        error={analyticsState.error}
        onRetry={onRetry}
        isEmpty={departments.length === 0}
        emptyTitle="No analytics for this year"
        emptyDescription="Choose another year or check that department KPI data has been recorded."
      >
        <MetricsGrid university={university} departmentsCount={departments.length} />
        <KpiChart departments={departments} kpis={kpis} />

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Faculty</th>
                  <th className="px-5 py-3">All Norms Met</th>
                  {kpis.map((k) => (
                    <th className="px-5 py-3" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {departments.map((row) => (
                  <tr key={row.department}>
                    <td className="px-5 py-4 font-semibold text-slate-900">{row.department}</td>
                    <td className="px-5 py-4">{row.facultyCount ?? row.totalFaculty ?? "—"}</td>
                    <td className="px-5 py-4 font-medium text-teal-700">
                      {row.fullCompliancePercent != null
                        ? `${Math.round(row.fullCompliancePercent)}%`
                        : "—"}
                    </td>
                    {kpis.map((name) => {
                      const k = row.kpis?.find((v) => v.name === name);
                      const share = k
                        ? (k.share ?? (k.total ? (k.meetingNorm / k.total) * 100 : k.meetingNorm))
                        : undefined;
                      return (
                        <td className="px-5 py-4" key={name}>
                          {share == null ? "—" : `${Math.round(share)}%`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </AsyncStateBoundary>
    </div>
  );
}
