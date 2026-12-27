import { buildQuery, type HttpClient, type IUsersService, type RequestOptions } from "@/shared/api";
import type { PagedResult, UserListParams, UserRole, UserSummary } from "@/shared/types";

export function createUsersService(client: HttpClient): IUsersService {
  return {
    list: (params: UserListParams = {}, options?: RequestOptions) =>
      client.request<PagedResult<UserSummary>>(`/api/users${buildQuery(params)}`, options),

    updateRole: (id: string, role: UserRole) =>
      client.request<UserSummary>(`/api/users/${id}/role`, {
        method: "PUT",
        body: JSON.stringify({ role }),
      }),
  };
}
