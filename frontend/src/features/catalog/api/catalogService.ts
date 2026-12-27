import {
  buildQuery,
  normalizeItem,
  type HttpClient,
  type ICatalogService,
  type RequestOptions,
} from "@/shared/api";
import type {
  Item,
  ItemSearchParams,
  ItemStatistics,
  PagedResult,
  UpsertItemRequest,
} from "@/shared/types";

function normalizeItemStats(raw: any): ItemStatistics {
  const views = raw?.cachedCounters?.views ?? raw?.funnel?.views ?? 0;
  const saves = raw?.cachedCounters?.saves ?? raw?.funnel?.saves ?? 0;
  const applies = raw?.cachedCounters?.applications ?? raw?.funnel?.applications ?? 0;
  const avgRating = raw?.rating?.average ?? raw?.cachedCounters?.avgRating ?? 0;
  const chart = (raw?.monthlyViews || []).map((m: any) => ({
    date: m.month,
    views: Number(m.count) || 0,
  }));

  return {
    ...raw,
    views,
    saves,
    applies,
    avgRating,
    chart,
    history: chart,
  };
}

export function createCatalogService(client: HttpClient): ICatalogService {
  return {
    async list(params: ItemSearchParams = {}, options?: RequestOptions): Promise<PagedResult<Item>> {
      const sort = params.sort || (params.sortBy === "name" ? "relevance" : params.sortBy);
      const res = await client.request<PagedResult<Item>>(
        `/api/items${buildQuery({ ...params, sort })}`,
        options,
      );
      return {
        ...res,
        items: (res.items || []).map(normalizeItem),
      };
    },

    async search(params: ItemSearchParams = {}, options?: RequestOptions): Promise<PagedResult<Item>> {
      const sort = params.sort || (params.sortBy === "name" ? "relevance" : params.sortBy);
      const res = await client.request<PagedResult<Item>>(
        `/api/items/search${buildQuery({ ...params, sort })}`,
        options,
      );
      return {
        ...res,
        items: (res.items || []).map(normalizeItem),
      };
    },

    async getById(id: string, options?: RequestOptions): Promise<Item> {
      const res = await client.request<Item>(`/api/items/${id}`, options);
      return normalizeItem(res);
    },

    async getStats(id: string, options?: RequestOptions): Promise<ItemStatistics> {
      const res = await client.request<any>(`/api/items/${id}/stats`, options);
      return normalizeItemStats(res);
    },

    async getSimilar(id: string, limit = 10, options?: RequestOptions): Promise<Item[]> {
      const res = await client.request<Item[]>(
        `/api/items/${id}/similar${buildQuery({ limit })}`,
        options,
      );
      return (res || []).map(normalizeItem);
    },

    async create(data: UpsertItemRequest): Promise<Item> {
      const res = await client.request<Item>("/api/items", {
        method: "POST",
        body: JSON.stringify(data),
      });
      return normalizeItem(res);
    },

    async update(id: string, data: UpsertItemRequest): Promise<Item> {
      const res = await client.request<Item>(`/api/items/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
      return normalizeItem(res);
    },

    async remove(id: string): Promise<void> {
      await client.request<void>(`/api/items/${id}`, { method: "DELETE" });
    },
  };
}
