import { createAnalyticsService } from "@/features/analytics";
import { createAuthService } from "@/features/auth";
import { createCatalogService } from "@/features/catalog";
import { createRecommendationsService } from "@/features/recommendations";
import { createUsersService } from "@/features/users";
import {
  createInteractionsService,
  httpClient,
  type IAppServices,
} from "@/shared/api";
import { createMockServices } from "../benchmark/mockServices";

export type AppServices = IAppServices;

/**
 * Dependency Injection service container passed into Redux Thunk extraArgument.
 * `mock` and `bench` builds swap in the in-memory container; normal builds remove that
 * branch (and the generator) at build time because __DATA_SOURCE__ is a constant.
 */
export function createAppServices(): AppServices {
  if (__DATA_SOURCE__ === "mock") return createMockServices();
  return {
    auth: createAuthService(httpClient),
    catalog: createCatalogService(httpClient),
    recommendations: createRecommendationsService(httpClient),
    interactions: createInteractionsService(httpClient),
    analytics: createAnalyticsService(httpClient),
    users: createUsersService(httpClient),
  };
}
