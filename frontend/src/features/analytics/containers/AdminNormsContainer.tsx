import { useCallback, useEffect } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { NormsTable } from "../components/NormsTable";
import {
  fetchKpiNorms,
  selectKpiNormsState,
  selectSavingNormPosition,
  updateKpiNorm,
} from "../model/analyticsSlice";

export function AdminNormsContainer() {
  const dispatch = useFeatureDispatch();
  const normsState = useFeatureSelector(selectKpiNormsState);
  const savingPosition = useFeatureSelector(selectSavingNormPosition);

  const load = useCallback(() => {
    void dispatch(fetchKpiNorms());
  }, [dispatch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = (position: string, label: string, targets: Record<string, number>) => {
    void dispatch(updateKpiNorm({ position, label, targets }));
  };

  return (
    <NormsTable
      normsState={normsState}
      savingPosition={savingPosition}
      onSave={handleSave}
      onRetry={load}
    />
  );
}
