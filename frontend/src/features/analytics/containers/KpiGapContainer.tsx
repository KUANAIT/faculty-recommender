import { useCallback, useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { KpiGapWidgetView } from "../components/KpiGapWidgetView";
import { fetchKpiGap, selectKpiGapState, selectKpiStale } from "../model/analyticsSlice";

export function KpiGapContainer() {
  const dispatch = useAppDispatch();
  const kpiGapState = useAppSelector(selectKpiGapState);
  const kpiStale = useAppSelector(selectKpiStale);

  const load = useCallback(() => {
    void dispatch(fetchKpiGap());
  }, [dispatch]);

  useEffect(() => {
    if (kpiGapState.status === "idle" || kpiStale) {
      load();
    }
  }, [kpiGapState.status, kpiStale, load]);

  return <KpiGapWidgetView kpiGapState={kpiGapState} onRetry={load} />;
}
