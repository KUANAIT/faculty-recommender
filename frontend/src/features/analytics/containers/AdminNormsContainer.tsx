import { useCallback, useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { NormsTable } from "../components/NormsTable";
import {
  fetchKpiNorms,
  selectKpiNormsState,
  selectSavingNormPosition,
  updateKpiNorm,
} from "../model/analyticsSlice";

export function AdminNormsContainer() {
  const dispatch = useAppDispatch();
  const normsState = useAppSelector(selectKpiNormsState);
  const savingPosition = useAppSelector(selectSavingNormPosition);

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
