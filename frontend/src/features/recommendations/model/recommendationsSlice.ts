import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { IAppServices } from "@/shared/api";
import {
  beginRequest,
  createAsyncState,
  isLatestRequest,
  isLoading,
  resolveRequest,
  settleRejected,
  type AsyncSliceState,
  type EvaluationResult,
  type Interaction,
  type InteractionRequest,
  type InteractionType,
  type PagedResult,
  type RebuildResult,
  type Recommendation,
  type RecommendationsResponse,
} from "@/shared/types";
import { extractErrorMessage } from "@/shared/utils";

export interface HistorySliceData extends PagedResult<Interaction> {
  completedIds: string[];
}

export interface RecommendationsState {
  feed: AsyncSliceState<RecommendationsResponse | null>;
  topPreview: AsyncSliceState<Recommendation[]>;
  history: AsyncSliceState<HistorySliceData>;
  busyItemId: string | null;
  rebuild: AsyncSliceState<RebuildResult | null>;
  evaluation: AsyncSliceState<EvaluationResult | null>;
  stale: boolean;
}

interface RecommendationsThunkConfig {
  extra: Pick<IAppServices, "recommendations" | "interactions">;
  rejectValue: string;
}

export const fetchRecommendations = createAsyncThunk<
  RecommendationsResponse,
  { limit?: number; type?: string },
  RecommendationsThunkConfig
>("recommendations/fetchFeed", async ({ limit = 10, type }, { extra, signal, rejectWithValue }) => {
  try {
    return await extra.recommendations.list(limit, type, { signal });
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Could not load recommendations."));
  }
});

export const fetchTopRecommendations = createAsyncThunk<
  Recommendation[],
  number | undefined,
  RecommendationsThunkConfig
>("recommendations/fetchTopPreview",
  async (limit = 5, { extra, rejectWithValue }) => {
    try {
      const res = await extra.recommendations.list(limit);
      return res.items;
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, "Could not load recommendations."));
    }
  },
  {
    condition: (_, { getState }) =>
      !isLoading((getState() as WithRecommendations).recommendations.topPreview),
  },
);

export const fetchInteractionHistory = createAsyncThunk<
  HistorySliceData,
  { type?: InteractionType; page?: number; pageSize?: number },
  RecommendationsThunkConfig
>(
  "recommendations/fetchHistory",
  async ({ type, page = 1, pageSize = 20 }, { extra, signal, rejectWithValue }) => {
    try {
      const [res, completionsRes] = await Promise.all([
        extra.recommendations.getHistory(type, page, pageSize, { signal }),
        extra.recommendations.getHistory("complete", 1, 100, { signal }).catch(() => ({
          items: [] as Interaction[],
          page: 1,
          pageSize: 100,
          total: 0,
        })),
      ]);

      return {
        ...res,
        completedIds: Array.from(new Set(completionsRes.items.map((item) => item.itemId))),
      };
    } catch (error) {
      return rejectWithValue(extractErrorMessage(error, "Could not load history."));
    }
  },
);

export const recordRecommendationInteraction = createAsyncThunk<
  { request: InteractionRequest; result: Interaction },
  InteractionRequest,
  RecommendationsThunkConfig
>("recommendations/recordInteraction", async (payload, { extra, rejectWithValue }) => {
  try {
    const result = await extra.interactions.record(payload);
    return { request: payload, result };
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Action failed."));
  }
});

export const rebuildSimilarities = createAsyncThunk<
  RebuildResult,
  void,
  RecommendationsThunkConfig
>("recommendations/rebuild", async (_, { extra, rejectWithValue }) => {
  try {
    return await extra.recommendations.rebuild();
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Rebuild failed."));
  }
});

export const evaluateRecommendations = createAsyncThunk<
  EvaluationResult,
  number,
  RecommendationsThunkConfig
>("recommendations/evaluate", async (k, { extra, rejectWithValue }) => {
  try {
    return await extra.recommendations.evaluate(k);
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Evaluation failed."));
  }
});

const initialState: RecommendationsState = {
  feed: createAsyncState<RecommendationsResponse | null>(null),
  topPreview: createAsyncState<Recommendation[]>([]),
  history: createAsyncState<HistorySliceData>({
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
    completedIds: [],
  }),
  busyItemId: null,
  rebuild: createAsyncState<RebuildResult | null>(null),
  evaluation: createAsyncState<EvaluationResult | null>(null),
  stale: false,
};

const recommendationsSlice = createSlice({
  name: "recommendations",
  initialState,
  reducers: {
    markRecommendationsStale(state) {
      state.stale = true;
    },
    resetRecommendations: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRecommendations.pending, (state, action) => {
        beginRequest(state.feed, action);
      })
      .addCase(fetchRecommendations.fulfilled, (state, action) => {
        if (!isLatestRequest(state.feed, action)) return;
        resolveRequest(state.feed, action.payload);
        state.stale = false;
      })
      .addCase(fetchRecommendations.rejected, (state, action) => {
        settleRejected(state.feed, action, action.payload ?? "Could not load recommendations.");
      })
      .addCase(fetchTopRecommendations.pending, (state, action) => {
        beginRequest(state.topPreview, action);
      })
      .addCase(fetchTopRecommendations.fulfilled, (state, action) => {
        if (!isLatestRequest(state.topPreview, action)) return;
        resolveRequest(state.topPreview, action.payload);
        state.stale = false;
      })
      .addCase(fetchTopRecommendations.rejected, (state, action) => {
        settleRejected(
          state.topPreview,
          action,
          action.payload ?? "Could not load recommendations.",
        );
      })
      .addCase(fetchInteractionHistory.pending, (state, action) => {
        beginRequest(state.history, action);
      })
      .addCase(fetchInteractionHistory.fulfilled, (state, action) => {
        if (!isLatestRequest(state.history, action)) return;
        resolveRequest(state.history, action.payload);
      })
      .addCase(fetchInteractionHistory.rejected, (state, action) => {
        settleRejected(state.history, action, action.payload ?? "Could not load history.");
      })
      .addCase(recordRecommendationInteraction.pending, (state, action) => {
        state.busyItemId = action.meta.arg.itemId;
      })
      .addCase(recordRecommendationInteraction.fulfilled, (state, action) => {
        state.busyItemId = null;
        const { itemId, type } = action.payload.request;
        if (type === "save") {
          if (state.feed.data) {
            state.feed.data.items = state.feed.data.items.map((rec) =>
              rec.item.id === itemId
                ? { ...rec, item: { ...rec.item, isSaved: true } }
                : rec,
            );
          }
          state.topPreview.data = state.topPreview.data.map((rec) =>
            rec.item.id === itemId
              ? { ...rec, item: { ...rec.item, isSaved: true } }
              : rec,
          );
        } else {
          state.stale = true;
        }
      })
      .addCase(recordRecommendationInteraction.rejected, (state) => {
        state.busyItemId = null;
      })
      .addCase(rebuildSimilarities.pending, (state) => {
        state.rebuild.status = "loading";
        state.rebuild.error = null;
      })
      .addCase(rebuildSimilarities.fulfilled, (state, action) => {
        state.rebuild.data = action.payload;
        state.rebuild.status = "succeeded";
        state.rebuild.lastUpdated = Date.now();
        state.stale = true;
      })
      .addCase(rebuildSimilarities.rejected, (state, action) => {
        state.rebuild.status = "failed";
        state.rebuild.error = action.payload ?? "Rebuild failed.";
      })
      .addCase(evaluateRecommendations.pending, (state) => {
        state.evaluation.status = "loading";
        state.evaluation.error = null;
      })
      .addCase(evaluateRecommendations.fulfilled, (state, action) => {
        state.evaluation.data = action.payload;
        state.evaluation.status = "succeeded";
        state.evaluation.lastUpdated = Date.now();
      })
      .addCase(evaluateRecommendations.rejected, (state, action) => {
        state.evaluation.status = "failed";
        state.evaluation.error = action.payload ?? "Evaluation failed.";
      });
  },
});

export const { markRecommendationsStale, resetRecommendations } = recommendationsSlice.actions;
export const recommendationsReducer = recommendationsSlice.reducer;

type WithRecommendations = { recommendations: RecommendationsState };

export const selectRecommendationsFeed = (state: WithRecommendations) => state.recommendations.feed;
export const selectTopRecommendations = (state: WithRecommendations) =>
  state.recommendations.topPreview;
export const selectInteractionHistory = (state: WithRecommendations) =>
  state.recommendations.history;
export const selectRecommendationBusyId = (state: WithRecommendations) =>
  state.recommendations.busyItemId;
export const selectRebuildState = (state: WithRecommendations) => state.recommendations.rebuild;
export const selectEvaluationState = (state: WithRecommendations) =>
  state.recommendations.evaluation;
export const selectRecommendationsStale = (state: WithRecommendations) => state.recommendations.stale;
