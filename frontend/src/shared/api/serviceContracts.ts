import type { RequestOptions } from "./httpClient";
import type {
  AuthResponse,
  DepartmentAnalyticsResponse,
  EvaluationResult,
  Interaction,
  InteractionRequest,
  Item,
  ItemSearchParams,
  ItemStatistics,
  KpiGapResponse,
  KpiNorm,
  LoginRequest,
  PagedResult,
  RebuildResult,
  RecommendationsResponse,
  RegisterRequest,
  UpdateKpiNormRequest,
  UpdateUserRequest,
  UpsertItemRequest,
  User,
  UserListParams,
  UserRole,
  UserSummary,
} from "@/shared/types";

export interface IAuthService {
  login(data: LoginRequest): Promise<AuthResponse>;
  register(data: RegisterRequest): Promise<AuthResponse>;
  getCurrentUser(): Promise<User>;
  updateProfile(data: UpdateUserRequest): Promise<User>;
}

export interface ICatalogService {
  list(params?: ItemSearchParams, options?: RequestOptions): Promise<PagedResult<Item>>;
  search(params?: ItemSearchParams, options?: RequestOptions): Promise<PagedResult<Item>>;
  getById(id: string, options?: RequestOptions): Promise<Item>;
  getStats(id: string, options?: RequestOptions): Promise<ItemStatistics>;
  getSimilar(id: string, limit?: number, options?: RequestOptions): Promise<Item[]>;
  create(data: UpsertItemRequest): Promise<Item>;
  update(id: string, data: UpsertItemRequest): Promise<Item>;
  remove(id: string): Promise<void>;
}

export interface IRecommendationsService {
  list(
    limit?: number,
    type?: string,
    options?: RequestOptions,
  ): Promise<RecommendationsResponse>;
  getHistory(
    type?: string,
    page?: number,
    pageSize?: number,
    options?: RequestOptions,
  ): Promise<PagedResult<Interaction>>;
  rebuild(): Promise<RebuildResult>;
  evaluate(k?: number): Promise<EvaluationResult>;
}

export interface IInteractionsService {
  record(data: InteractionRequest): Promise<Interaction>;
}

export interface IAnalyticsService {
  getKpiGap(year?: number): Promise<KpiGapResponse>;
  getDepartments(year: number, options?: RequestOptions): Promise<DepartmentAnalyticsResponse>;
  listNorms(): Promise<KpiNorm[]>;
  updateNorm(position: string, data: UpdateKpiNormRequest): Promise<KpiNorm>;
}

export interface IUsersService {
  list(params?: UserListParams, options?: RequestOptions): Promise<PagedResult<UserSummary>>;
  updateRole(id: string, role: UserRole): Promise<UserSummary>;
}

/**
 * Dependency Injection container passed into Redux Thunk extraArgument.
 */
export interface IAppServices {
  auth: IAuthService;
  catalog: ICatalogService;
  recommendations: IRecommendationsService;
  interactions: IInteractionsService;
  analytics: IAnalyticsService;
  users: IUsersService;
}
