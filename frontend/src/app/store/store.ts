import { configureStore } from "@reduxjs/toolkit";
import { forceLogout } from "@/features/auth";
import { setUnauthorizedHandler } from "@/shared/api";
import { listenerMiddleware } from "./listenerMiddleware";
import { rootReducer, type RootState } from "./rootReducer";
import { createAppServices } from "./services";

export function createAppStore() {
  const services = createAppServices();

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: {
          extraArgument: services,
        },
      }).prepend(listenerMiddleware.middleware),
  });

  setUnauthorizedHandler(() => {
    store.dispatch(forceLogout());
  });

  return store;
}

export const store = createAppStore();

export type { RootState };
export type AppDispatch = typeof store.dispatch;
