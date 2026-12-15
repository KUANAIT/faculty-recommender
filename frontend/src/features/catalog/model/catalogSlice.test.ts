import { configureStore } from "@reduxjs/toolkit";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/shared/api";
import type { Item, ItemSearchParams, PagedResult } from "@/shared/types";
import { createFakeServices, deferred } from "@/test/fakeServices";
import { catalogReducer, searchCatalogItems, selectCatalogSearch } from "./catalogSlice";

const page = (ids: string[]): PagedResult<Item> => ({
  items: ids.map((id) => ({ id, name: id }) as Item),
  page: 1,
  pageSize: 12,
  total: ids.length,
});

function makeStore(search: (params?: ItemSearchParams) => Promise<PagedResult<Item>>) {
  return configureStore({
    reducer: { catalog: catalogReducer },
    middleware: (gdm) =>
      gdm({ thunk: { extraArgument: createFakeServices({ catalog: { search } }) } }),
  });
}

describe("catalogSlice / searchCatalogItems", () => {
  it("moves idle -> loading -> succeeded and stores the page", async () => {
    const gate = deferred<PagedResult<Item>>();
    const store = makeStore(() => gate.promise);

    expect(selectCatalogSearch(store.getState()).status).toBe("idle");
    const pending = store.dispatch(searchCatalogItems({ q: "grant" }));
    expect(selectCatalogSearch(store.getState()).status).toBe("loading");

    gate.resolve(page(["a", "b"]));
    await pending;

    const state = selectCatalogSearch(store.getState());
    expect(state.status).toBe("succeeded");
    expect(state.data.items.map((i) => i.id)).toEqual(["a", "b"]);
    expect(state.error).toBeNull();
    expect(state.lastUpdated).not.toBeNull();
  });

  it("moves to failed and keeps the API message on error", async () => {
    const store = makeStore(() =>
      Promise.reject(new ApiError(500, { message: "Mongo is down" })),
    );

    await store.dispatch(searchCatalogItems({}));

    const state = selectCatalogSearch(store.getState());
    expect(state.status).toBe("failed");
    expect(state.error).toBe("Mongo is down");
  });

  it("ignores a slow response for superseded filters (latest request wins)", async () => {
    const slow = deferred<PagedResult<Item>>();
    const fast = deferred<PagedResult<Item>>();
    const store = makeStore((params) => (params?.q === "old" ? slow.promise : fast.promise));

    const first = store.dispatch(searchCatalogItems({ q: "old" }));
    const second = store.dispatch(searchCatalogItems({ q: "new" }));

    fast.resolve(page(["new-1"]));
    await second;
    slow.resolve(page(["old-1"])); // arrives last, must not overwrite
    await first;

    const state = selectCatalogSearch(store.getState());
    expect(state.status).toBe("succeeded");
    expect(state.data.items.map((i) => i.id)).toEqual(["new-1"]);
  });

  it("ignores a late failure from a superseded request", async () => {
    const slow = deferred<PagedResult<Item>>();
    const store = makeStore((params) =>
      params?.q === "old" ? slow.promise : Promise.resolve(page(["ok"])),
    );

    const first = store.dispatch(searchCatalogItems({ q: "old" }));
    await store.dispatch(searchCatalogItems({ q: "new" }));
    slow.reject(new Error("timeout"));
    await first;

    const state = selectCatalogSearch(store.getState());
    expect(state.status).toBe("succeeded");
    expect(state.error).toBeNull();
  });
});
