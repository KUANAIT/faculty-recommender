import { useCallback, useEffect } from "react";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import { AdminAnalyticsView } from "../components/AdminAnalyticsView";
import {
  fetchDepartmentAnalytics,
  selectAnalyticsYear,
  selectDepartmentsAnalytics,
  setAnalyticsYear,
} from "../model/analyticsSlice";

export function AdminAnalyticsContainer() {
  const dispatch = useAppDispatch();
  const year = useAppSelector(selectAnalyticsYear);
  const analyticsState = useAppSelector(selectDepartmentsAnalytics);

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
