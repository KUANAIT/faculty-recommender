import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { useAbortableRequest, useFeatureDispatch, useFeatureSelector } from "@/shared/hooks";
import { readOption, toSearchParams } from "@/shared/utils";
import { AdminAnalyticsView } from "../components/AdminAnalyticsView";
import {
  fetchDepartmentAnalytics,
  selectDepartmentsAnalytics,
} from "../model/analyticsSlice";

export function AdminAnalyticsContainer() {
  const dispatch = useFeatureDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
  const year = Number(readOption(searchParams, "year", years.map(String)) ?? currentYear);
  const analyticsState = useFeatureSelector(selectDepartmentsAnalytics);

  const load = useAbortableRequest(
    useCallback(() => dispatch(fetchDepartmentAnalytics(year)), [dispatch, year]),
  );

  return (
    <AdminAnalyticsView
      year={year}
      years={years}
      analyticsState={analyticsState}
      onChangeYear={(nextYear) => setSearchParams(toSearchParams({ year: nextYear }))}
      onRetry={load}
    />
  );
}
