import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { parseRole } from "@/shared/constants";
import { ApiError, tokenStore, type IAppServices } from "@/shared/api";
import {
  createAsyncState,
  type AsyncSliceState,
  type LoginRequest,
  type RegisterRequest,
  type UpdateUserRequest,
  type User,
} from "@/shared/types";
import { extractErrorMessage } from "@/shared/utils";

export interface AuthErrorPayload {
  message: string;
  fieldErrors?: Record<string, string[]>;
}

export interface AuthState {
  user: User | null;
  initialized: boolean;
  authRequest: AsyncSliceState<null>;
  authFieldErrors: Record<string, string[]>;
  profileRequest: AsyncSliceState<null>;
  profileFieldErrors: Record<string, string[]>;
}

interface AuthThunkConfig {
  extra: Pick<IAppServices, "auth">;
  rejectValue: AuthErrorPayload;
}

function toRejectPayload(error: unknown, fallback: string): AuthErrorPayload {
  if (error instanceof ApiError) {
    return { message: error.message, fieldErrors: error.fieldErrors };
  }
  return { message: extractErrorMessage(error, fallback) };
}

export const fetchCurrentUser = createAsyncThunk<User | null, void, AuthThunkConfig>(
  "auth/fetchCurrentUser",
  async (_, { extra, rejectWithValue }) => {
    if (!tokenStore.get()) return null;
    try {
      return await extra.auth.getCurrentUser();
    } catch (error) {
      // The HTTP client already drops the token on 401. Any other failure (server restarting,
      // no network) keeps it, so reloading the page restores the session.
      return rejectWithValue(toRejectPayload(error, "Could not restore session."));
    }
  },
);

export const loginUser = createAsyncThunk<User, LoginRequest, AuthThunkConfig>(
  "auth/login",
  async (credentials, { extra, rejectWithValue }) => {
    try {
      const result = await extra.auth.login(credentials);
      tokenStore.set(result.token);
      if (result.user && result.user.kpiHistory && result.user.kpiHistory.length > 0) {
        return result.user;
      }
      try {
        return await extra.auth.getCurrentUser();
      } catch {
        return result.user;
      }
    } catch (error) {
      return rejectWithValue(toRejectPayload(error, "Unable to connect to the server."));
    }
  },
);

export const registerUser = createAsyncThunk<User, RegisterRequest, AuthThunkConfig>(
  "auth/register",
  async (payload, { extra, rejectWithValue }) => {
    try {
      const result = await extra.auth.register(payload);
      tokenStore.set(result.token);
      if (result.user) return result.user;
      return await extra.auth.getCurrentUser();
    } catch (error) {
      return rejectWithValue(toRejectPayload(error, "Unable to connect to the server."));
    }
  },
);

export const updateUserProfile = createAsyncThunk<User, UpdateUserRequest, AuthThunkConfig>(
  "auth/updateProfile",
  async (payload, { extra, rejectWithValue }) => {
    try {
      return await extra.auth.updateProfile(payload);
    } catch (error) {
      return rejectWithValue(toRejectPayload(error, "Update failed."));
    }
  },
);

const initialState: AuthState = {
  user: null,
  initialized: !tokenStore.get(),
  authRequest: createAsyncState(null),
  authFieldErrors: {},
  profileRequest: createAsyncState(null),
  profileFieldErrors: {},
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout(state) {
      tokenStore.clear();
      state.user = null;
      state.initialized = true;
      state.authRequest = createAsyncState(null);
      state.authFieldErrors = {};
    },
    forceLogout(state) {
      tokenStore.clear();
      state.user = null;
      state.initialized = true;
    },
    clearAuthErrors(state) {
      state.authRequest.error = null;
      state.authFieldErrors = {};
    },
    clearProfileErrors(state) {
      state.profileRequest.error = null;
      state.profileFieldErrors = {};
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCurrentUser.pending, (state) => {
        if (!state.initialized) state.authRequest.status = "loading";
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.initialized = true;
        state.authRequest.status = "idle";
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.user = null;
        state.initialized = true;
        state.authRequest.status = "idle";
      })
      .addCase(loginUser.pending, (state) => {
        state.authRequest.status = "loading";
        state.authRequest.error = null;
        state.authFieldErrors = {};
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.initialized = true;
        state.authRequest.status = "succeeded";
        state.authRequest.lastUpdated = Date.now();
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.authRequest.status = "failed";
        state.authRequest.error = action.payload?.message ?? "Sign in failed.";
        state.authFieldErrors = action.payload?.fieldErrors ?? {};
      })
      .addCase(registerUser.pending, (state) => {
        state.authRequest.status = "loading";
        state.authRequest.error = null;
        state.authFieldErrors = {};
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.initialized = true;
        state.authRequest.status = "succeeded";
        state.authRequest.lastUpdated = Date.now();
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.authRequest.status = "failed";
        state.authRequest.error = action.payload?.message ?? "Registration failed.";
        state.authFieldErrors = action.payload?.fieldErrors ?? {};
      })
      .addCase(updateUserProfile.pending, (state) => {
        state.profileRequest.status = "loading";
        state.profileRequest.error = null;
        state.profileFieldErrors = {};
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.user = action.payload;
        state.profileRequest.status = "succeeded";
        state.profileRequest.lastUpdated = Date.now();
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.profileRequest.status = "failed";
        state.profileRequest.error = action.payload?.message ?? "Update failed.";
        state.profileFieldErrors = action.payload?.fieldErrors ?? {};
      });
  },
});

export const { logout, forceLogout, clearAuthErrors, clearProfileErrors } = authSlice.actions;
export const authReducer = authSlice.reducer;

type WithAuth = { auth: AuthState };

export const selectCurrentUser = (state: WithAuth) => state.auth.user;
export const selectAuthInitialized = (state: WithAuth) => state.auth.initialized;
export const selectIsAuthenticated = (state: WithAuth) => Boolean(state.auth.user);
/** The only source of the role is the profile the API returned, never the token in localStorage. */
export const selectCurrentRole = (state: WithAuth) => parseRole(state.auth.user?.role);
export const selectAuthRequest = (state: WithAuth) => state.auth.authRequest;
export const selectAuthFieldErrors = (state: WithAuth) => state.auth.authFieldErrors;
export const selectProfileRequest = (state: WithAuth) => state.auth.profileRequest;
export const selectProfileFieldErrors = (state: WithAuth) => state.auth.profileFieldErrors;
