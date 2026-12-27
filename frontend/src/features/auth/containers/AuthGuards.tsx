import { Outlet } from "react-router";
import type { Permission } from "@/shared/constants";
import { usePermissions } from "@/shared/hooks";
import { ForbiddenPage } from "@/shared/ui";

/**
 * Route guard. Without the permission it renders the 403 page in place: the URL stays, and the
 * child route never mounts, so its lazy chunk is not downloaded and its data is not requested.
 */
export function RequirePermission({ permission }: { permission: Permission }) {
  const { can } = usePermissions();
  return can(permission) ? <Outlet /> : <ForbiddenPage />;
}
