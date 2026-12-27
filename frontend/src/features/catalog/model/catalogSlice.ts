import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { ApiError, type IAppServices } from "@/shared/api";
import {
  beginRequest,
  createAsyncState,
  isLatestRequest,
  resolveRequest,
  settleRejected,
  type AsyncSliceState,
  type Interaction,
  type InteractionRequest,
  type Item,
  type ItemSearchParams,
  type ItemStatistics,
  type PagedResult,
  type UpsertItemRequest,
} from "@/shared/types";
import { extractErrorMessage } from "@/shared/utils";

export interface CatalogMutationError {
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export interface CatalogState {
  search: AsyncSliceState<PagedResult<Item>>;
  item: AsyncSliceState<Item | null>;
  stats: AsyncSliceState<ItemStatistics | null>;
  similar: AsyncSliceState<{ itemId: string; items: Item[] } | null>;
  interactionBusy: boolean;
  adminList: AsyncSliceState<Item[]>;
  adminMutation: AsyncSliceState<null>;
  adminFieldErrors: Record<string, string[]>;
}

interface CatalogThunkConfig {
  extra: Pick<IAppServices, "catalog" | "interactions">;
  rejectValue: CatalogMutationError;
}

function toRejectError(error: unknown, fallback: string): CatalogMutationError {
  if (error instanceof ApiError) {
    return { message: error.message, fieldErrors: error.fieldErrors };
  }
  return { message: extractErrorMessage(error, fallback) };
}

export const searchCatalogItems = createAsyncThunk<
  PagedResult<Item>,
  ItemSearchParams,
  CatalogThunkConfig
>("catalog/search", async (params, { extra, signal, rejectWithValue }) => {
  try {
    return await extra.catalog.search(params, { signal });
  } catch (error) {
    return rejectWithValue(toRejectError(error, "Could not load catalog."));
  }
});

/** Loaded by the item layout; the API records a view, so switching tabs must not repeat it. */
export const fetchItem = createAsyncThunk<Item, string, CatalogThunkConfig>(
  "catalog/fetchItem",
  async (id, { extra, signal, rejectWithValue }) => {
    try {
      return await extra.catalog.getById(id, { signal });
    } catch (error) {
      return rejectWithValue(toRejectError(error, "Could not load this item."));
    }
  },
);

export const fetchItemStats = createAsyncThunk<ItemStatistics, string, CatalogThunkConfig>(
  "catalog/fetchStats",
  async (id, { extra, signal, rejectWithValue }) => {
    try {
      return await extra.catalog.getStats(id, { signal });
    } catch (error) {
      return rejectWithValue(toRejectError(error, "Could not load item statistics."));
    }
  },
);

export const fetchSimilarItems = createAsyncThunk<Item[], string, CatalogThunkConfig>(
  "catalog/fetchSimilar",
  async (id, { extra, signal, rejectWithValue }) => {
    try {
      return await extra.catalog.getSimilar(id, undefined, { signal });
    } catch (error) {
      return rejectWithValue(toRejectError(error, "Could not load similar items."));
    }
  },
);

export const recordCatalogInteraction = createAsyncThunk<
  { request: InteractionRequest; result: Interaction },
  InteractionRequest,
  CatalogThunkConfig
>("catalog/recordInteraction", async (payload, { extra, dispatch, getState, rejectWithValue }) => {
  try {
    const result = await extra.interactions.record(payload);
    // Counters changed; reload them only if the Statistics tab has already shown them.
    const { stats } = (getState() as WithCatalog).catalog;
    if (stats.data?.itemId === payload.itemId) void dispatch(fetchItemStats(payload.itemId));
    return { request: payload, result };
  } catch (error) {
    return rejectWithValue(toRejectError(error, "Action failed."));
  }
});

export const fetchAdminItems = createAsyncThunk<Item[], void, CatalogThunkConfig>(
  "catalog/fetchAdminItems",
  async (_, { extra, signal, rejectWithValue }) => {
    try {
      // The API caps pageSize at 100; the admin grid needs the whole catalog (2,000+ items),
      // so read page 1, then fetch the remaining pages in parallel.
      const pageSize = 100;
      const first = await extra.catalog.list({ page: 1, pageSize }, { signal });
      const pages = first.totalPages ?? Math.ceil(first.total / pageSize);
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, pages - 1) }, (_, i) =>
          extra.catalog.list({ page: i + 2, pageSize }, { signal }),
        ),
      );
      return [first, ...rest].flatMap((res) => res.items);
    } catch (error) {
      return rejectWithValue(toRejectError(error, "Could not load catalog items."));
    }
  },
);

export const saveAdminItem = createAsyncThunk<
  { item: Item; mode: "create" | "update" },
  { id?: string; payload: UpsertItemRequest },
  CatalogThunkConfig
>("catalog/saveAdminItem", async ({ id, payload }, { extra, rejectWithValue }) => {
  try {
    const item = id
      ? await extra.catalog.update(id, payload)
      : await extra.catalog.create(payload);
    return { item, mode: id ? "update" : "create" };
  } catch (error) {
    return rejectWithValue(toRejectError(error, "Could not save item."));
  }
});

export const deleteAdminItem = createAsyncThunk<string, string, CatalogThunkConfig>(
  "catalog/deleteAdminItem",
  async (id, { extra, rejectWithValue }) => {
    try {
      await extra.catalog.remove(id);
      return id;
    } catch (error) {
      return rejectWithValue(toRejectError(error, "Could not delete item."));
    }
  },
);

const initialState: CatalogState = {
  search: createAsyncState<PagedResult<Item>>({
    items: [],
    page: 1,
    pageSize: 12,
    total: 0,
  }),
  item: createAsyncState<Item | null>(null),
  stats: createAsyncState<ItemStatistics | null>(null),
  similar: createAsyncState<{ itemId: string; items: Item[] } | null>(null),
  interactionBusy: false,
  adminList: createAsyncState<Item[]>([]),
  adminMutation: createAsyncState(null),
  adminFieldErrors: {},
};

const catalogSlice = createSlice({
  name: "catalog",
  initialState,
  reducers: {
    /** Session cleanup: the next user of this browser must not see the previous user's data. */
    resetCatalog: () => initialState,
    clearAdminErrors(state) {
      state.adminMutation.error = null;
      state.adminFieldErrors = {};
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(searchCatalogItems.pending, (state, action) => {
        beginRequest(state.search, action);
      })
      .addCase(searchCatalogItems.fulfilled, (state, action) => {
        if (!isLatestRequest(state.search, action)) return;
        resolveRequest(state.search, action.payload);
      })
      .addCase(searchCatalogItems.rejected, (state, action) => {
        settleRejected(state.search, action, action.payload?.message ?? "Could not load catalog.");
      })
      .addCase(fetchItem.pending, (state, action) => {
        beginRequest(state.item, action);
      })
      .addCase(fetchItem.fulfilled, (state, action) => {
        if (!isLatestRequest(state.item, action)) return;
        resolveRequest(state.item, action.payload);
      })
      .addCase(fetchItem.rejected, (state, action) => {
        settleRejected(state.item, action, action.payload?.message ?? "Could not load item.");
      })
      .addCase(fetchItemStats.pending, (state, action) => {
        beginRequest(state.stats, action);
      })
      .addCase(fetchItemStats.fulfilled, (state, action) => {
        if (!isLatestRequest(state.stats, action)) return;
        resolveRequest(state.stats, action.payload);
      })
      .addCase(fetchItemStats.rejected, (state, action) => {
        settleRejected(state.stats, action, action.payload?.message ?? "Could not load statistics.");
      })
      .addCase(fetchSimilarItems.pending, (state, action) => {
        beginRequest(state.similar, action);
      })
      .addCase(fetchSimilarItems.fulfilled, (state, action) => {
        if (!isLatestRequest(state.similar, action)) return;
        resolveRequest(state.similar, { itemId: action.meta.arg, items: action.payload });
      })
      .addCase(fetchSimilarItems.rejected, (state, action) => {
        settleRejected(state.similar, action, action.payload?.message ?? "Could not load similar items.");
      })
      .addCase(recordCatalogInteraction.pending, (state) => {
        state.interactionBusy = true;
      })
      .addCase(recordCatalogInteraction.fulfilled, (state, action) => {
        state.interactionBusy = false;
        const current = state.item.data;
        const { type, outcome, rating, itemId } = action.payload.request;
        if (!current || current.id !== itemId) return;

        if (type === "save") current.isSaved = true;
        if (type === "apply") current.isApplied = true;
        if (type === "complete") {
          current.isCompleted = true;
          current.userOutcome = outcome;
        }
        if (type === "rate") {
          current.userRating = rating;
        }
      })
      .addCase(recordCatalogInteraction.rejected, (state) => {
        state.interactionBusy = false;
      })
      .addCase(fetchAdminItems.pending, (state, action) => {
        beginRequest(state.adminList, action);
      })
      .addCase(fetchAdminItems.fulfilled, (state, action) => {
        if (!isLatestRequest(state.adminList, action)) return;
        resolveRequest(state.adminList, action.payload);
      })
      .addCase(fetchAdminItems.rejected, (state, action) => {
        settleRejected(state.adminList, action, action.payload?.message ?? "Could not load catalog items.");
      })
      .addCase(saveAdminItem.pending, (state) => {
        state.adminMutation.status = "loading";
        state.adminMutation.error = null;
        state.adminFieldErrors = {};
      })
      .addCase(saveAdminItem.fulfilled, (state, action) => {
        state.adminMutation.status = "succeeded";
        state.adminMutation.lastUpdated = Date.now();
        const { item, mode } = action.payload;
        if (mode === "update") {
          state.adminList.data = state.adminList.data.map((existing) =>
            existing.id === item.id ? item : existing,
          );
        } else {
          state.adminList.data.unshift(item);
        }
      })
      .addCase(saveAdminItem.rejected, (state, action) => {
        state.adminMutation.status = "failed";
        state.adminMutation.error = action.payload?.message ?? "Could not save item.";
        state.adminFieldErrors = action.payload?.fieldErrors ?? {};
      })
      .addCase(deleteAdminItem.fulfilled, (state, action) => {
        state.adminList.data = state.adminList.data.filter((item) => item.id !== action.payload);
      });
  },
});

export const { clearAdminErrors, resetCatalog } = catalogSlice.actions;
export const catalogReducer = catalogSlice.reducer;

type WithCatalog = { catalog: CatalogState };

export const selectCatalogSearch = (state: WithCatalog) => state.catalog.search;
export const selectItem = (state: WithCatalog) => state.catalog.item;
export const selectItemStats = (state: WithCatalog) => state.catalog.stats;
export const selectSimilarItems = (state: WithCatalog) => state.catalog.similar;
export const selectCatalogInteractionBusy = (state: WithCatalog) => state.catalog.interactionBusy;
export const selectAdminCatalogItems = (state: WithCatalog) => state.catalog.adminList;
export const selectAdminCatalogMutation = (state: WithCatalog) => state.catalog.adminMutation;
export const selectAdminCatalogFieldErrors = (state: WithCatalog) => state.catalog.adminFieldErrors;
