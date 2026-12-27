import { createContext, useCallback, useContext } from "react";
import { hasPermission, type Permission } from "@/shared/constants";
import type { UserRole } from "@/shared/types";

/**
 * Role of the signed-in user. ProtectedAppLayout provides it from the auth slice, so features can
 * check permissions without importing the auth feature. The default (no provider) allows nothing.
 */
export const RoleContext = createContext<UserRole | undefined>(undefined);

export function usePermissions() {
  const role = useContext(RoleContext);
  const can = useCallback((permission: Permission) => hasPermission(role, permission), [role]);
  return { role, can };
}
