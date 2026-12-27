import { describe, expect, it, vi } from "vitest";
import { fetchKpiGap, selectKpiGapState } from "@/features/analytics";
import { fetchCurrentUser, logout } from "@/features/auth";
import {
  fetchItemDetails,
  refreshItemStats,
  searchCatalogItems,
  selectCatalogSearch,
  selectItemDetails,
} from "@/features/catalog";
import { ApiError, createHttpClient, tokenStore } from "@/shared/api";
import type { Item, ItemStatistics, KpiGapResponse, PagedResult } from "@/shared/types";
import { createFakeServices, deferred } from "@/test/fakeServices";
import { createAppStore } from "./store";

const page = (id: string): PagedResult<Item> => ({
  items: [{ id, name: id } as Item],
  page: 1,
  pageSize: 12,
  total: 1,
});

describe("cancelling requests", () => {
  it("passes the abort signal down to the service", async () => {
    let received: AbortSignal | undefined;
    const store = createAppStore(
      createFakeServices({
        catalog: {
          search: (_, options) => {
            received = options?.signal;
            return new Promise(() => {});
          },
        },
      }),
    );
    const request = store.dispatch(searchCatalogItems({ q: "a" }));
    expect(received?.aborted).toBe(false);
    request.abort();
    await request;
    expect(received?.aborted).toBe(true);
  });

  it("does not report a cancelled request as an error", async () => {
    const store = createAppStore(
      createFakeServices({ catalog: { search: () => new Promise(() => {}) } }),
    );
    const request = store.dispatch(searchCatalogItems({ q: "a" }));
    request.abort();
    await request;
    expect(selectCatalogSearch(store.getState())).toMatchObject({ status: "idle", error: null });
  });

  it("returns to the last good results when a refresh is cancelled", async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce(page("first"))
      .mockReturnValueOnce(new Promise(() => {}));
    const store = createAppStore(createFakeServices({ catalog: { search } }));
    await store.dispatch(searchCatalogItems({ q: "a" }));
    const request = store.dispatch(searchCatalogItems({ q: "b" }));
    request.abort();
    await request;
    const state = selectCatalogSearch(store.getState());
    expect(state.status).toBe("succeeded");
    expect(state.data.items[0].id).toBe("first");
  });

  it("aborting the old request does not disturb the new one", async () => {
    const gate = deferred<PagedResult<Item>>();
    const search = vi
      .fn()
      .mockReturnValueOnce(new Promise(() => {}))
      .mockReturnValueOnce(gate.promise);
    const store = createAppStore(createFakeServices({ catalog: { search } }));
    const old = store.dispatch(searchCatalogItems({ q: "a" }));
    old.abort();
    const current = store.dispatch(searchCatalogItems({ q: "ab" }));
    await old;
    expect(selectCatalogSearch(store.getState()).status).toBe("loading");
    gate.resolve(page("ab"));
    await current;
    expect(selectCatalogSearch(store.getState()).data.items[0].id).toBe("ab");
  });
});

describe("redundant and late responses", () => {
  it("runs one KPI request when two components ask at the same time", async () => {
    const getKpiGap = vi.fn(async () => ({ lines: [] }) as unknown as KpiGapResponse);
    const store = createAppStore(createFakeServices({ analytics: { getKpiGap } }));
    await Promise.all([store.dispatch(fetchKpiGap()), store.dispatch(fetchKpiGap())]);
    expect(getKpiGap).toHaveBeenCalledTimes(1);
    await store.dispatch(fetchKpiGap());
    expect(getKpiGap).toHaveBeenCalledTimes(2);
  });

  it("does not hand one user's KPI data to the next session", async () => {
    const gate = deferred<KpiGapResponse>();
    const store = createAppStore(
      createFakeServices({ analytics: { getKpiGap: () => gate.promise } }),
    );
    const pending = store.dispatch(fetchKpiGap());
    store.dispatch(logout());
    gate.resolve({ fullName: "Previous user" } as KpiGapResponse);
    await pending;
    expect(selectKpiGapState(store.getState())).toMatchObject({ status: "idle", data: null });
  });

  it("drops late statistics of an item that is no longer open", async () => {
    const late = deferred<ItemStatistics>();
    const stats = { views: 1 } as ItemStatistics;
    const getStats = vi
      .fn()
      .mockResolvedValueOnce(stats)
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce(stats);
    const store = createAppStore(
      createFakeServices({
        catalog: { getById: async (id) => ({ id }) as Item, getStats, getSimilar: async () => [] },
      }),
    );
    await store.dispatch(fetchItemDetails("a"));
    const refresh = store.dispatch(refreshItemStats("a"));
    await store.dispatch(fetchItemDetails("b"));
    late.resolve({ views: 999 } as ItemStatistics);
    await refresh;
    expect(selectItemDetails(store.getState()).data.stats?.views).toBe(1);
  });
});

describe("HTTP client failures", () => {
  it("turns a network failure into a readable message", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(createHttpClient({ baseUrl: "" }).request("/x")).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining("Cannot reach the server"),
    });
  });

  it("explains a 403 that has no body", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 403 }));
    await expect(createHttpClient({ baseUrl: "" }).request("/x")).rejects.toMatchObject({
      status: 403,
      message: expect.stringContaining("permission"),
    });
  });

  it("keeps the session token when the server is unreachable", async () => {
    tokenStore.set("t");
    const store = createAppStore(
      createFakeServices({
        auth: { getCurrentUser: () => Promise.reject(new ApiError(0, { message: "offline" })) },
      }),
    );
    await store.dispatch(fetchCurrentUser());
    expect(tokenStore.get()).toBe("t");
    tokenStore.clear();
  });
});
