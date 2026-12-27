import { describe, expect, it } from "vitest";
import { hasPermission, parseRole, ROLE_PERMISSIONS } from "./permissions";

describe("role permissions", () => {
  it("gives faculty no administration permissions", () => {
    expect(ROLE_PERMISSIONS.faculty.size).toBe(0);
  });

  it("lets a manager edit items but not delete them, change norms or manage users", () => {
    expect(hasPermission("manager", "items:edit")).toBe(true);
    expect(hasPermission("manager", "norms:view")).toBe(true);
    expect(hasPermission("manager", "items:delete")).toBe(false);
    expect(hasPermission("manager", "norms:edit")).toBe(false);
    expect(hasPermission("manager", "users:manage")).toBe(false);
  });

  it("gives an admin everything a manager has", () => {
    for (const permission of ROLE_PERMISSIONS.manager) {
      expect(hasPermission("admin", permission)).toBe(true);
    }
  });

  it("fails closed for unknown and missing roles", () => {
    expect(parseRole("superuser")).toBeUndefined();
    expect(parseRole(undefined)).toBeUndefined();
    expect(hasPermission(undefined, "admin:access")).toBe(false);
    expect(parseRole("Admin")).toBe("admin");
  });
});
