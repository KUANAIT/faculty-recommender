import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { IAppServices } from "@/shared/api";
import {
  beginRequest,
  createAsyncState,
  isLatestRequest,
  rejectRequest,
  resolveRequest,
  type AsyncSliceState,
  type PagedResult,
  type UserListParams,
  type UserRole,
  type UserSummary,
} from "@/shared/types";
import { extractErrorMessage } from "@/shared/utils";

export interface UsersState {
  list: AsyncSliceState<PagedResult<UserSummary>>;
  /** Users whose role change is in flight. */
  savingIds: string[];
}

interface UsersThunkConfig {
  extra: Pick<IAppServices, "users">;
  rejectValue: string;
}

export const fetchUsers = createAsyncThunk<
  PagedResult<UserSummary>,
  UserListParams,
  UsersThunkConfig
>("users/fetch", async (params, { extra, rejectWithValue }) => {
  try {
    return await extra.users.list(params);
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Could not load users."));
  }
});

export const changeUserRole = createAsyncThunk<
  UserSummary,
  { id: string; role: UserRole },
  UsersThunkConfig
>("users/changeRole", async ({ id, role }, { extra, rejectWithValue }) => {
  try {
    return await extra.users.updateRole(id, role);
  } catch (error) {
    return rejectWithValue(extractErrorMessage(error, "Could not change the role."));
  }
});

const initialState: UsersState = {
  list: createAsyncState<PagedResult<UserSummary>>({ items: [], page: 1, pageSize: 20, total: 0 }),
  savingIds: [],
};

const usersSlice = createSlice({
  name: "users",
  initialState,
  reducers: {
    resetUsers: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUsers.pending, (state, action) => {
        beginRequest(state.list, action);
      })
      .addCase(fetchUsers.fulfilled, (state, action) => {
        if (!isLatestRequest(state.list, action)) return;
        resolveRequest(state.list, action.payload);
      })
      .addCase(fetchUsers.rejected, (state, action) => {
        if (!isLatestRequest(state.list, action)) return;
        rejectRequest(state.list, action.payload ?? "Could not load users.");
      })
      .addCase(changeUserRole.pending, (state, action) => {
        state.savingIds.push(action.meta.arg.id);
      })
      .addCase(changeUserRole.fulfilled, (state, action) => {
        state.savingIds = state.savingIds.filter((id) => id !== action.meta.arg.id);
        // The role shown is the one the server confirmed, not the one that was clicked.
        const user = state.list.data.items.find((row) => row.id === action.payload.id);
        if (user) user.role = action.payload.role;
      })
      .addCase(changeUserRole.rejected, (state, action) => {
        state.savingIds = state.savingIds.filter((id) => id !== action.meta.arg.id);
      });
  },
});

export const { resetUsers } = usersSlice.actions;
export const usersReducer = usersSlice.reducer;

type WithUsers = { users: UsersState };

export const selectUsersList = (state: WithUsers) => state.users.list;
export const selectSavingUserIds = (state: WithUsers) => state.users.savingIds;
