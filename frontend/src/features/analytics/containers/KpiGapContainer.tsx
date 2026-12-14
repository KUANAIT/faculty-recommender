import { useCallback, useEffect } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { KpiGapWidgetView } from "../components/KpiGapWidgetView";
import { fetchKpiGap, selectKpiGapState, selectKpiStale } from "../model/analyticsSlice";

export function KpiGapContainer() {
  const dispatch = useFeatureDispatch();
  const kpiGapState = useFeatureSelector(selectKpiGapState);
  const kpiStale = useFeatureSelector(selectKpiStale);

  const load = useCallback(() => {
    void dispatch(fetchKpiGap());
  }, [dispatch]);

  useEffect(() => {
    if (kpiGapState.status === "idle" || (kpiStale && kpiGapState.status === "succeeded")) {
      load();
    }
  }, [kpiGapState.status, kpiStale, load]);

  return <KpiGapWidgetView kpiGapState={kpiGapState} onRetry={load} />;
}
