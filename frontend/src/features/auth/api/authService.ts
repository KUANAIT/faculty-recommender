import { type HttpClient, type IAuthService, normalizeUser } from "@/shared/api";
import type { AuthResponse, LoginRequest, RegisterRequest, UpdateUserRequest, User } from "@/shared/types";

export function createAuthService(client: HttpClient): IAuthService {
  return {
    async login(data: LoginRequest): Promise<AuthResponse> {
      const res = await client.request<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      });
      return {
        ...res,
        user: normalizeUser(res.user),
      };
    },

    async register(data: RegisterRequest): Promise<AuthResponse> {
      const fullName =
        data.fullName ||
        `${data.firstName || ""} ${data.lastName || ""}`.trim() ||
        "Faculty Member";
      const payload = {
        email: data.email,
        password: data.password,
        fullName,
        department: data.department,
        position: data.position,
        yearsOfExperience: data.yearsOfExperience ?? 1,
        teachingLoadHours: data.teachingLoadHours ?? 400,
        researchAreas: data.researchAreas || [],
      };
      const res = await client.request<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      return {
        ...res,
        user: normalizeUser(res.user),
      };
    },

    async getCurrentUser(): Promise<User> {
      const res = await client.request<User>("/api/users/me");
      return normalizeUser(res);
    },

    async updateProfile(data: UpdateUserRequest): Promise<User> {
      const fullName =
        data.fullName ||
        (data.firstName || data.lastName
          ? `${data.firstName || ""} ${data.lastName || ""}`.trim()
          : undefined);

      const payload: Record<string, unknown> = {};
      if (fullName) payload.fullName = fullName;
      if (data.department) payload.department = data.department;
      if (data.position) payload.position = data.position;
      if (data.yearsOfExperience != null) payload.yearsOfExperience = data.yearsOfExperience;
      if (data.teachingLoadHours != null) payload.teachingLoadHours = data.teachingLoadHours;
      if (data.researchAreas) payload.researchAreas = data.researchAreas;

      const res = await client.request<User>("/api/users/me", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      return normalizeUser(res);
    },
  };
}
