import { useCallback } from "react";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { AdminAnalyticsView } from "../components/AdminAnalyticsView";
import {
  fetchDepartmentAnalytics,
  selectAnalyticsYear,
  selectDepartmentsAnalytics,
  setAnalyticsYear,
} from "../model/analyticsSlice";

export function AdminAnalyticsContainer() {
  const dispatch = useFeatureDispatch();
  const year = useFeatureSelector(selectAnalyticsYear);
  const analyticsState = useFeatureSelector(selectDepartmentsAnalytics);

  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchDepartmentAnalytics(year)), [dispatch, year]),
  );

  return (
    <AdminAnalyticsView
      year={year}
      analyticsState={analyticsState}
      onChangeYear={(nextYear) => dispatch(setAnalyticsYear(nextYear))}
      onRetry={load}
    />
  );
}
