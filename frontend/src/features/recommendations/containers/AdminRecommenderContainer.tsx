import { useState } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { AdminRecommenderView } from "../components/AdminRecommenderView";
import {
  evaluateRecommendations,
  rebuildSimilarities,
  selectEvaluationState,
  selectRebuildState,
} from "../model/recommendationsSlice";

export function AdminRecommenderContainer() {
  const dispatch = useFeatureDispatch();
  const rebuildState = useFeatureSelector(selectRebuildState);
  const evaluationState = useFeatureSelector(selectEvaluationState);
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
