import { Navigate, Outlet } from "react-router";
import { useAppSelector } from "@/app/store/hooks";
import { usePermissions } from "@/shared/hooks";
import { selectCurrentUser, selectIsAdmin } from "../model/authSlice";

export function RequireAdminGuard() {
  const user = useAppSelector(selectCurrentUser);
  const isAdminFromState = useAppSelector(selectIsAdmin);
  const { isAdmin } = usePermissions(user?.role);

  return isAdminFromState || isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
