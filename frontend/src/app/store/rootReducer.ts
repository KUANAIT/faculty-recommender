import { combineReducers } from "@reduxjs/toolkit";
import { analyticsReducer } from "@/features/analytics";
import { authReducer } from "@/features/auth";
import { catalogReducer } from "@/features/catalog";
import { notificationsReducer } from "@/features/notifications";
import { recommendationsReducer } from "@/features/recommendations";

export const rootReducer = combineReducers({
  analytics: analyticsReducer,
  auth: authReducer,
  catalog: catalogReducer,
  notifications: notificationsReducer,
  recommendations: recommendationsReducer,
});

export type RootState = ReturnType<typeof rootReducer>;
