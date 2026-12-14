import {
  buildQuery,
  normalizeDepartmentAnalytics,
  normalizeKpiGap,
  normalizeKpiNorms,
  type HttpClient,
  type IAnalyticsService,
} from "@/shared/api";
import type {
  DepartmentAnalyticsResponse,
  KpiGapResponse,
  KpiNorm,
  UpdateKpiNormRequest,
} from "@/shared/types";

export function createAnalyticsService(client: HttpClient): IAnalyticsService {
  return {
    async getKpiGap(year?: number): Promise<KpiGapResponse> {
      const res = await client.request<KpiGapResponse>(
        `/api/users/me/kpi-gap${buildQuery({ year })}`,
      );
      return normalizeKpiGap(res);
    },

    async getDepartments(year: number): Promise<DepartmentAnalyticsResponse> {
      const res = await client.request<DepartmentAnalyticsResponse>(
        `/api/analytics/departments${buildQuery({ year })}`,
      );
      return normalizeDepartmentAnalytics(res);
    },

    async listNorms(): Promise<KpiNorm[]> {
      const res = await client.request<KpiNorm[]>("/api/kpi-norms");
      return normalizeKpiNorms(res);
    },

    async updateNorm(position: string, data: UpdateKpiNormRequest): Promise<KpiNorm> {
      const res = await client.request<KpiNorm>(`/api/kpi-norms/${position}`, {
        method: "PUT",
        body: JSON.stringify({ targets: data.targets }),
      });
      return normalizeKpiNorms([res])[0];
    },
  };
}
