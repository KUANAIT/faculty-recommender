export { createAnalyticsService } from "./api/analyticsService";
export {
  analyticsReducer,
  fetchDepartmentAnalytics,
  fetchKpiGap,
  fetchKpiNorms,
  markAnalyticsStale,
  resetAnalytics,
  selectAnalyticsYear,
  selectDepartmentsAnalytics,
  selectKpiGapState,
  selectKpiNormsState,
  selectKpiStale,
  selectSavingNormPosition,
  setAnalyticsYear,
  updateKpiNorm,
} from "./model/analyticsSlice";
export type { AnalyticsState } from "./model/analyticsSlice";
