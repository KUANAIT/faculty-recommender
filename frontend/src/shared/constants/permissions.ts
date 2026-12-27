import type { UserRole } from "@/shared/types";

/**
 * Role and permission specification of the client. Routes, menu entries and buttons ask for a
 * permission, never for a role, so a new role is one more line in ROLE_PERMISSIONS.
 * The API enforces the same rules on its own ([Authorize(Roles = ...)]); this map only decides
 * what the interface offers.
 */
export type Permission =
  | "admin:access"
  | "analytics:view"
  | "items:edit"
  | "items:delete"
  | "norms:view"
  | "norms:edit"
  | "recommender:manage"
  | "users:manage";

const MANAGER_PERMISSIONS: readonly Permission[] = [
  "admin:access",
  "analytics:view",
  "items:edit",
  "norms:view",
];

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, ReadonlySet<Permission>>> = {
  faculty: new Set(),
  manager: new Set(MANAGER_PERMISSIONS),
  admin: new Set([
    ...MANAGER_PERMISSIONS,
    "items:delete",
    "norms:edit",
    "recommender:manage",
    "users:manage",
  ]),
};

export const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  faculty: "Faculty",
  manager: "Manager",
  admin: "Administrator",
};

export const USER_ROLES = Object.keys(ROLE_LABELS) as UserRole[];

/** Unknown or missing values give undefined, which has no permissions (fail closed). */
export function parseRole(raw: string | null | undefined): UserRole | undefined {
  const value = raw?.toLowerCase();
  return USER_ROLES.find((role) => role === value);
}

export function hasPermission(role: UserRole | undefined, permission: Permission): boolean {
  return role !== undefined && ROLE_PERMISSIONS[role].has(permission);
}
