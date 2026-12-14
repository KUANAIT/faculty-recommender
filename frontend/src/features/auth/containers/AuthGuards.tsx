import { Navigate, Outlet } from "react-router";
import { useFeatureSelector, usePermissions } from "@/shared/hooks";
import { selectCurrentUser, selectIsAdmin } from "../model/authSlice";

export function RequireAdminGuard() {
  const user = useFeatureSelector(selectCurrentUser);
  const isAdminFromState = useFeatureSelector(selectIsAdmin);
  const { isAdmin } = usePermissions(user?.role);

  return isAdminFromState || isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
