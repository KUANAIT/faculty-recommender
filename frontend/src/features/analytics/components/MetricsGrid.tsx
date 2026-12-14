import type { KpiAggregate } from "@/shared/types";
import { Card } from "@/shared/ui";

export interface MetricsGridProps {
  university: KpiAggregate | null;
  departmentsCount: number;
}

/**
 * Pure presenter for university-wide KPI summary cards.
 */
export function MetricsGrid({ university, departmentsCount }: MetricsGridProps) {
  if (!university) return null;

  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Total Faculty</p>
        <p className="mt-2 text-3xl font-bold text-slate-900">{university.facultyCount}</p>
        <p className="mt-1 text-xs text-slate-500">Across all departments</p>
      </Card>
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Full Compliance
        </p>
        <p className="mt-2 text-3xl font-bold text-teal-700">
          {Math.round(university.fullCompliancePercent)}%
        </p>
        <p className="mt-1 text-xs text-slate-500">Met all KPI norms</p>
      </Card>
      <Card className="p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Departments tracked
        </p>
        <p className="mt-2 text-3xl font-bold text-slate-900">{departmentsCount}</p>
        <p className="mt-1 text-xs text-slate-500">University academic units</p>
      </Card>
    </div>
  );
}
