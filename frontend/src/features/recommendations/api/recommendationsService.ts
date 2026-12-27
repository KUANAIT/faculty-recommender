import {
  buildQuery,
  normalizeEvaluation,
  normalizeInteraction,
  normalizeRecommendations,
  type HttpClient,
  type IRecommendationsService,
  type RequestOptions,
} from "@/shared/api";
import type {
  EvaluationResult,
  Interaction,
  PagedResult,
  RebuildResult,
  RecommendationsResponse,
} from "@/shared/types";

export function createRecommendationsService(client: HttpClient): IRecommendationsService {
  return {
    async list(
      limit = 10,
      type?: string,
      options?: RequestOptions,
    ): Promise<RecommendationsResponse> {
      const res = await client.request<RecommendationsResponse>(
        `/api/recommendations${buildQuery({ limit, type })}`,
        options,
      );
      return normalizeRecommendations(res);
    },

    async getHistory(
      type?: string,
      page = 1,
      pageSize = 20,
      options?: RequestOptions,
    ): Promise<PagedResult<Interaction>> {
      const res = await client.request<PagedResult<Interaction>>(
        `/api/users/me/history${buildQuery({ type, page, pageSize })}`,
        options,
      );
      return {
        ...res,
        items: (res.items || []).map(normalizeInteraction),
      };
    },

    async rebuild(): Promise<RebuildResult> {
      return client.request<RebuildResult>("/api/recommendations/rebuild", {
        method: "POST",
      });
    },

    async evaluate(k = 10): Promise<EvaluationResult> {
      const res = await client.request<any>(
        `/api/recommendations/evaluate${buildQuery({ k })}`,
      );
      return normalizeEvaluation(res);
    },
  };
}
