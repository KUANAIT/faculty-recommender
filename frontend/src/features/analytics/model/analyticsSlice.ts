import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { IAppServices } from "@/shared/api";
import {
  beginRequest,
  createAsyncState,
  isLatestRequest,
  isLoading,
  resolveRequest,
  settleRejected,
  type AsyncSliceState,
  type DepartmentAnalyticsResponse,
  type KpiGapResponse,
  type KpiNorm,
} from "@/shared/types";
import { extractErrorMessage } from "@/shared/utils";

export interface AnalyticsState {
  kpiGap: AsyncSliceState<KpiGapResponse | null>;
  departments: AsyncSliceState<DepartmentAnalyticsResponse | null>;
  selectedYear: number;
  norms: AsyncSliceState<KpiNorm[]>;
  savingNormPosition: string | null;
  kpiStale: boolean;
}

interface AnalyticsThunkConfig {
  extra: Pick<IAppServices, "analytics">;
  rejectValue: string;
}

export const fetchKpiGap = createAsyncThunk<
  KpiGapResponse,
  number | undefined,
  AnalyticsThunkConfig
>(
  "analytics/fetchKpiGap",
  async (year, { extra, rejectWithValue }) => {
    try {
      return await extra.analytics.getKpiGap(year);
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, "Could not load KPI gap."));
    }
  },
  { condition: (_, { getState }) => !isLoading((getState() as WithAnalytics).analytics.kpiGap) },
);

export const fetchDepartmentAnalytics = createAsyncThunk<
  DepartmentAnalyticsResponse,
  number,
  AnalyticsThunkConfig
>("analytics/fetchDepartments", async (year, { extra, signal, rejectWithValue }) => {
  try {
    return await extra.analytics.getDepartments(year, { signal });
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Could not load analytics."));
  }
});

export const fetchKpiNorms = createAsyncThunk<KpiNorm[], void, AnalyticsThunkConfig>(
  "analytics/fetchNorms",
  async (_, { extra, rejectWithValue }) => {
    try {
      return await extra.analytics.listNorms();
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, "Could not load KPI norms."));
    }
  },
  { condition: (_, { getState }) => !isLoading((getState() as WithAnalytics).analytics.norms) },
);

export const updateKpiNorm = createAsyncThunk<
  { norm: KpiNorm; label: string },
  { position: string; label: string; targets: Record<string, number> },
  AnalyticsThunkConfig
>("analytics/updateNorm", async ({ position, label, targets }, { extra, rejectWithValue }) => {
  try {
    const norm = await extra.analytics.updateNorm(position, { targets });
    return { norm, label };
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Could not save norms."));
  }
});

const initialState: AnalyticsState = {
  kpiGap: createAsyncState<KpiGapResponse | null>(null),
  departments: createAsyncState<DepartmentAnalyticsResponse | null>(null),
  selectedYear: new Date().getFullYear(),
  norms: createAsyncState<KpiNorm[]>([]),
  savingNormPosition: null,
  kpiStale: false,
};

const analyticsSlice = createSlice({
  name: "analytics",
  initialState,
  reducers: {
    setAnalyticsYear(state, action: PayloadAction<number>) {
      state.selectedYear = action.payload;
    },
    markAnalyticsStale(state) {
      state.kpiStale = true;
    },
    resetAnalytics: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchKpiGap.pending, (state, action) => {
        beginRequest(state.kpiGap, action);
      })
      .addCase(fetchKpiGap.fulfilled, (state, action) => {
        if (!isLatestRequest(state.kpiGap, action)) return;
        resolveRequest(state.kpiGap, action.payload);
        state.kpiStale = false;
      })
      .addCase(fetchKpiGap.rejected, (state, action) => {
        settleRejected(state.kpiGap, action, action.payload ?? "Could not load KPI gap.");
      })
      .addCase(fetchDepartmentAnalytics.pending, (state, action) => {
        beginRequest(state.departments, action);
      })
      .addCase(fetchDepartmentAnalytics.fulfilled, (state, action) => {
        if (!isLatestRequest(state.departments, action)) return;
        resolveRequest(state.departments, action.payload);
      })
      .addCase(fetchDepartmentAnalytics.rejected, (state, action) => {
        settleRejected(state.departments, action, action.payload ?? "Could not load analytics.");
      })
      .addCase(fetchKpiNorms.pending, (state, action) => {
        beginRequest(state.norms, action);
      })
      .addCase(fetchKpiNorms.fulfilled, (state, action) => {
        if (!isLatestRequest(state.norms, action)) return;
        resolveRequest(state.norms, action.payload);
      })
      .addCase(fetchKpiNorms.rejected, (state, action) => {
        settleRejected(state.norms, action, action.payload ?? "Could not load KPI norms.");
      })
      .addCase(updateKpiNorm.pending, (state, action) => {
        state.savingNormPosition = action.meta.arg.position;
      })
      .addCase(updateKpiNorm.fulfilled, (state, action) => {
        state.savingNormPosition = null;
        const updated = action.payload.norm;
        state.norms.data = state.norms.data.map((norm) =>
          String(norm.position) === String(updated.position) ? updated : norm,
        );
        state.kpiStale = true;
      })
      .addCase(updateKpiNorm.rejected, (state) => {
        state.savingNormPosition = null;
      });
  },
});

export const { setAnalyticsYear, markAnalyticsStale, resetAnalytics } = analyticsSlice.actions;
export const analyticsReducer = analyticsSlice.reducer;

type WithAnalytics = { analytics: AnalyticsState };

export const selectKpiGapState = (state: WithAnalytics) => state.analytics.kpiGap;
export const selectDepartmentsAnalytics = (state: WithAnalytics) => state.analytics.departments;
export const selectAnalyticsYear = (state: WithAnalytics) => state.analytics.selectedYear;
export const selectKpiNormsState = (state: WithAnalytics) => state.analytics.norms;
export const selectSavingNormPosition = (state: WithAnalytics) =>
  state.analytics.savingNormPosition;
export const selectKpiStale = (state: WithAnalytics) => state.analytics.kpiStale;
