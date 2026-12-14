import { Navigate, Outlet, useLocation } from "react-router";
import { useAppSelector } from "@/app/store/hooks";
import { usePermissions } from "@/shared/hooks";
import { selectAuthInitialized, selectCurrentUser, selectIsAdmin } from "../model/authSlice";

export function RequireAdminGuard() {
  const user = useAppSelector(selectCurrentUser);
  const isAdminFromState = useAppSelector(selectIsAdmin);
  const { isAdmin } = usePermissions(user?.role);

  return isAdminFromState || isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

export function RequireAuthRedirect() {
  const location = useLocation();
  const initialized = useAppSelector(selectAuthInitialized);
  const user = useAppSelector(selectCurrentUser);

  if (!initialized) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50">
        <div className="size-8 animate-spin rounded-full border-3 border-slate-200 border-t-teal-700" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
