import { useState } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { AdminRecommenderView } from "../components/AdminRecommenderView";
import {
  evaluateRecommendations,
  rebuildSimilarities,
  selectEvaluationState,
  selectRebuildState,
} from "../model/recommendationsSlice";

export function AdminRecommenderContainer() {
  const dispatch = useAppDispatch();
  const rebuildState = useAppSelector(selectRebuildState);
  const evaluationState = useAppSelector(selectEvaluationState);
  const [k, setK] = useState(10);

  return (
    <AdminRecommenderView
      k={k}
      rebuildState={rebuildState}
      evaluationState={evaluationState}
      onChangeK={setK}
      onRebuild={() => void dispatch(rebuildSimilarities())}
      onEvaluate={() => void dispatch(evaluateRecommendations(k))}
    />
  );
}
