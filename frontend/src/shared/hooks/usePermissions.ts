import { useMemo } from "react";
import { tokenStore } from "@/shared/api";
import type { UserRole } from "@/shared/types";

export interface PermissionsState {
  role: UserRole | undefined;
  isAdmin: boolean;
  isFaculty: boolean;
  hasRole: (required: UserRole) => boolean;
}

/**
 * Computes RBAC permission flags purely from the provided role or stored JWT claims.
 */
export function usePermissions(userRole?: string | null): PermissionsState {
  return useMemo(() => {
    const normalized = (userRole || tokenStore.decodeRole() || "").toLowerCase();
    const role: UserRole | undefined =
      normalized === "admin" ? "admin" : normalized === "faculty" ? "faculty" : undefined;

    return {
      role,
      isAdmin: role === "admin",
      isFaculty: role === "faculty",
      hasRole: (required: UserRole) => role === required || role === "admin",
    };
  }, [userRole]);
}
