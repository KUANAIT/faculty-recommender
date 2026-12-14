import { createAnalyticsService } from "@/features/analytics";
import { createAuthService } from "@/features/auth";
import { createCatalogService } from "@/features/catalog";
import { createRecommendationsService } from "@/features/recommendations";
import {
  createInteractionsService,
  httpClient,
  type IAppServices,
} from "@/shared/api";

export type AppServices = IAppServices;

/**
 * Dependency Injection service container passed into Redux Thunk extraArgument.
 */
export function createAppServices(): AppServices {
  return {
    auth: createAuthService(httpClient),
    catalog: createCatalogService(httpClient),
    recommendations: createRecommendationsService(httpClient),
    interactions: createInteractionsService(httpClient),
    analytics: createAnalyticsService(httpClient),
  };
}
