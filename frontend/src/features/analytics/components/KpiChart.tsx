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
import type { DepartmentAnalytics } from "@/shared/types";
import { Card } from "@/shared/ui";

const COLORS = ["#0f766e", "#2563eb", "#d97706", "#7c3aed", "#db2777", "#475569"];

export interface KpiChartProps {
  departments: DepartmentAnalytics[];
  kpis: string[];
}

/**
 * Pure presenter rendering Recharts bar comparison of KPI compliance by department.
 */
export function KpiChart({ departments, kpis }: KpiChartProps) {
  const chartData = departments.map((d) => ({
    department: d.department,
    ...Object.fromEntries(
      (d.kpis || []).map((k) => [
        k.name,
        Math.round(k.share ?? (k.total ? (k.meetingNorm / k.total) * 100 : k.meetingNorm)),
      ]),
    ),
  }));

  return (
    <Card className="mb-6 p-6">
      <h2 className="font-bold text-slate-900">Faculty meeting norms (%)</h2>
      <div className="mt-6 h-[360px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="department" tick={{ fontSize: 11 }} stroke="#94a3b8" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" unit="%" />
            <Tooltip formatter={(value: any) => [`${value}%`]} />
            <Legend />
            {kpis.map((kpi, i) => (
              <Bar
                key={kpi}
                dataKey={kpi}
                fill={COLORS[i % COLORS.length]}
                radius={[3, 3, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
