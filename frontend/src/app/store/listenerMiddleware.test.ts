import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markAnalyticsStale } from "@/features/analytics";
import { forceLogout } from "@/features/auth";
import { recordCatalogInteraction } from "@/features/catalog";
import type { Interaction } from "@/shared/types";
import { createFakeServices } from "@/test/fakeServices";
import { createAppStore } from "./store";

/**
 * Integration tests for cross-feature choreography. The catalog feature never
 * imports analytics, recommendations or notifications; these effects exist only
 * because app/store/listenerMiddleware.ts wires them together.
 */
describe("listenerMiddleware cross-feature effects", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function storeWithSuccessfulInteraction() {
    return createAppStore(
      createFakeServices({
        interactions: {
          record: async (req) => ({ id: "i1", itemId: req.itemId, type: req.type }) as Interaction,
        },
        catalog: { getStats: async () => ({ views: 1 }) as never },
      }),
    );
  }

  it("catalog completion (success) notifies and marks analytics + recommendations stale", async () => {
    const store = storeWithSuccessfulInteraction();

    await store.dispatch(
      recordCatalogInteraction({ itemId: "item-1", type: "complete", outcome: "success" }),
    );

    const state = store.getState();
    expect(state.analytics.kpiStale).toBe(true);
    expect(state.recommendations.stale).toBe(true);
    expect(state.notifications.toasts).toHaveLength(1);
    expect(state.notifications.items[0].category).toBe("KPI");
  });

  it("a failed completion leaves KPI caches untouched", async () => {
    const store = storeWithSuccessfulInteraction();

    await store.dispatch(
      recordCatalogInteraction({ itemId: "item-1", type: "complete", outcome: "fail" }),
    );

    expect(store.getState().analytics.kpiStale).toBe(false);
  });

  it("toasts auto-dismiss after 4.5 s without any React timer", async () => {
    const store = storeWithSuccessfulInteraction();
    await store.dispatch(recordCatalogInteraction({ itemId: "item-1", type: "save" }));
    expect(store.getState().notifications.toasts).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(4500);

    expect(store.getState().notifications.toasts).toHaveLength(0);
    expect(store.getState().notifications.items).toHaveLength(1); // log survives
  });

  it("forceLogout clears session-scoped caches and raises an error toast", () => {
    const store = storeWithSuccessfulInteraction();
    store.dispatch(markAnalyticsStale());

    store.dispatch(forceLogout());

    const state = store.getState();
    expect(state.analytics.kpiStale).toBe(false);
    expect(state.notifications.items[0].type).toBe("error");
  });
});
