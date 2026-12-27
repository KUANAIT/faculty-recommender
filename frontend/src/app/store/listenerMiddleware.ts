import { createListenerMiddleware, isAnyOf, type TypedStartListening } from "@reduxjs/toolkit";
import {
  markAnalyticsStale,
  resetAnalytics,
  updateKpiNorm,
} from "@/features/analytics";
import {
  forceLogout,
  loginUser,
  logout,
  registerUser,
  updateUserProfile,
  type AuthErrorPayload,
} from "@/features/auth";
import {
  deleteAdminItem,
  recordCatalogInteraction,
  resetCatalog,
  saveAdminItem,
  type CatalogMutationError,
} from "@/features/catalog";
import { dismissToast, notify } from "@/features/notifications";
import {
  evaluateRecommendations,
  markRecommendationsStale,
  rebuildSimilarities,
  recordRecommendationInteraction,
  resetRecommendations,
} from "@/features/recommendations";
import { changeUserRole, resetUsers } from "@/features/users";
import { ROLE_LABELS } from "@/shared/constants";
import type { AppServices } from "./services";
import type { AppDispatch, RootState } from "./store";

export const listenerMiddleware = createListenerMiddleware();

export type AppStartListening = TypedStartListening<RootState, AppDispatch, AppServices>;

export const startAppListening = listenerMiddleware.startListening as AppStartListening;

const isAuthFailureAction = isAnyOf(
  loginUser.rejected,
  registerUser.rejected,
  updateUserProfile.rejected,
);

const isCatalogFailureAction = isAnyOf(
  recordCatalogInteraction.rejected,
  saveAdminItem.rejected,
  deleteAdminItem.rejected,
);

const isRecommendationFailureAction = isAnyOf(
  recordRecommendationInteraction.rejected,
  rebuildSimilarities.rejected,
  evaluateRecommendations.rejected,
);

const isCatalogMutationForRecommendations = isAnyOf(
  recordCatalogInteraction.fulfilled,
  saveAdminItem.fulfilled,
  deleteAdminItem.fulfilled,
);

const isSessionResetAction = isAnyOf(logout, forceLogout);

type AuthRejectedAction = { type: string; payload?: AuthErrorPayload };
type CatalogRejectedAction = { type: string; payload?: CatalogMutationError };
type RecommendationRejectedAction = { type: string; payload?: string };

// 1. Auto-dismiss transient toast popups without timer logic in React components.
startAppListening({
  actionCreator: notify,
  effect: async (action, listenerApi) => {
    await listenerApi.delay(4500);
    listenerApi.dispatch(dismissToast(action.payload.id));
  },
});

// 2. Auth -> Notifications & session cache cleanup.
startAppListening({
  actionCreator: loginUser.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({ message: "Welcome back.", type: "success", category: "Auth" }),
    );
  },
});

startAppListening({
  actionCreator: registerUser.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({ message: "Your account is ready.", type: "success", category: "Auth" }),
    );
  },
});

startAppListening({
  actionCreator: updateUserProfile.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({ message: "Profile updated.", type: "success", category: "Profile" }),
    );
    listenerApi.dispatch(markAnalyticsStale());
    listenerApi.dispatch(markRecommendationsStale());
  },
});

startAppListening({
  matcher: (action): action is AuthRejectedAction => isAuthFailureAction(action),
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload?.message || "Authentication request failed.",
        type: "error",
        category: "Auth",
      }),
    );
  },
});

startAppListening({
  actionCreator: forceLogout,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: "Your session has expired. Please sign in again.",
        type: "error",
        category: "Auth",
      }),
    );
  },
});

startAppListening({
  actionCreator: logout,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({ message: "Signed out.", type: "info", category: "Auth", silent: true }),
    );
  },
});

startAppListening({
  matcher: isSessionResetAction,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(resetAnalytics());
    listenerApi.dispatch(resetRecommendations());
    listenerApi.dispatch(resetCatalog());
    listenerApi.dispatch(resetUsers());
  },
});

// 3. Catalog -> Notifications, Recommendations & Analytics (KPI impact on completion).
startAppListening({
  actionCreator: recordCatalogInteraction.fulfilled,
  effect: (action, listenerApi) => {
    const { request, result } = action.payload;
    const message =
      result.message ||
      (request.type === "rate"
        ? `Rated ${request.rating} out of 5.`
        : request.type === "complete"
          ? request.outcome === "success"
            ? "Outcome recorded (success). Your KPI progress was updated!"
            : "Outcome recorded (not successful). KPIs unchanged."
          : request.type === "save"
            ? "Item saved to bookmarks."
            : "Application recorded.");

    listenerApi.dispatch(
      notify({
        message,
        type: "success",
        category: request.type === "complete" ? "KPI" : "Catalog",
      }),
    );

    if (request.type === "complete" && request.outcome === "success") {
      listenerApi.dispatch(markAnalyticsStale());
    }
  },
});

startAppListening({
  actionCreator: saveAdminItem.fulfilled,
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload.mode === "update" ? "Item updated." : "Item created.",
        type: "success",
        category: "Catalog",
      }),
    );
  },
});

startAppListening({
  actionCreator: deleteAdminItem.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({ message: "Item deleted.", type: "success", category: "Catalog" }),
    );
  },
});

startAppListening({
  matcher: (action): action is CatalogRejectedAction => isCatalogFailureAction(action),
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload?.message || "Catalog action failed.",
        type: "error",
        category: "Catalog",
      }),
    );
  },
});

startAppListening({
  matcher: isCatalogMutationForRecommendations,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(markRecommendationsStale());
  },
});

// 4. Recommendations -> Notifications & Analytics.
startAppListening({
  actionCreator: recordRecommendationInteraction.fulfilled,
  effect: (action, listenerApi) => {
    const { request, result } = action.payload;
    const message =
      result.message ||
      (request.type === "view"
        ? "Recommendation dismissed."
        : request.type === "save"
          ? "Item saved to bookmarks."
          : request.type === "complete"
            ? request.outcome === "success"
              ? "Success recorded! KPI progress updated."
              : "Outcome recorded (not successful)."
            : "Application recorded.");

    listenerApi.dispatch(
      notify({
        message,
        type: "success",
        category: request.type === "complete" ? "KPI" : "Recommendations",
      }),
    );

    if (request.type === "complete" && request.outcome === "success") {
      listenerApi.dispatch(markAnalyticsStale());
    }
  },
});

startAppListening({
  actionCreator: rebuildSimilarities.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: "Similarity model rebuilt.",
        type: "success",
        category: "Recommender",
      }),
    );
  },
});

startAppListening({
  actionCreator: evaluateRecommendations.fulfilled,
  effect: (_, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: "Evaluation complete.",
        type: "success",
        category: "Recommender",
      }),
    );
  },
});

startAppListening({
  matcher: (action): action is RecommendationRejectedAction =>
    isRecommendationFailureAction(action),
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload || "Recommendations request failed.",
        type: "error",
        category: "Recommender",
      }),
    );
  },
});

// 5. Analytics -> Notifications & Recommendations.
startAppListening({
  actionCreator: updateKpiNorm.fulfilled,
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: `${action.payload.label} norms updated.`,
        type: "success",
        category: "Analytics",
      }),
    );
    listenerApi.dispatch(markRecommendationsStale());
  },
});

startAppListening({
  actionCreator: updateKpiNorm.rejected,
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload || "Could not save norms.",
        type: "error",
        category: "Analytics",
      }),
    );
  },
});

// 6. Users -> Notifications.
startAppListening({
  actionCreator: changeUserRole.fulfilled,
  effect: (action, listenerApi) => {
    const { fullName, role } = action.payload;
    listenerApi.dispatch(
      notify({
        message: `${fullName} is now ${ROLE_LABELS[role]}.`,
        type: "success",
        category: "Users",
      }),
    );
  },
});

startAppListening({
  actionCreator: changeUserRole.rejected,
  effect: (action, listenerApi) => {
    listenerApi.dispatch(
      notify({
        message: action.payload || "Could not change the role.",
        type: "error",
        category: "Users",
      }),
    );
  },
});
