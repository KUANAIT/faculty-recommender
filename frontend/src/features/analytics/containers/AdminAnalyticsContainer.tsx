import { useCallback, useEffect } from "react";
import { useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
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

  const load = useCallback(() => {
    void dispatch(fetchDepartmentAnalytics(year));
  }, [dispatch, year]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminAnalyticsView
      year={year}
      analyticsState={analyticsState}
      onChangeYear={(nextYear) => dispatch(setAnalyticsYear(nextYear))}
      onRetry={load}
    />
  );
}
