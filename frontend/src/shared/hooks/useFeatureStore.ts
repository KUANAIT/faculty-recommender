import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";
import type { IAppServices } from "@/shared/api";

/**
 * Thunk-capable dispatch contract available to feature containers without importing app/store.
 */
export type FeatureDispatch = ThunkDispatch<Record<string, unknown>, IAppServices, UnknownAction>;

/**
 * Typed dispatch hook for feature containers.
 */
export const useFeatureDispatch = useDispatch.withTypes<FeatureDispatch>();

/**
 * Typed selector hook bound only to a feature's local state projection (e.g. WithAuth, WithCatalog).
 */
export function useFeatureSelector<TSliceState, TSelected>(
  selector: (state: TSliceState) => TSelected,
): TSelected {
  return useSelector<TSliceState, TSelected>(selector);
}
