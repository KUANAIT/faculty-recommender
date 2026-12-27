import { Suspense, useCallback, useState } from "react";
import { Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import { useAppDispatch, useAppSelector } from "@/app/store/hooks";
import {
  logout,
  selectAuthInitialized,
  selectCurrentRole,
  selectCurrentUser,
} from "@/features/auth";
import {
  NotificationCenterContainer,
  selectUiSettings,
  toggleSidebar,
} from "@/features/notifications";
import { hasPermission, type Permission } from "@/shared/constants";
import { RoleContext } from "@/shared/hooks";
import { AppShellLayout, PageLoader } from "@/shared/ui";

/**
 * App-level composition uniting Auth state, Notifications/UI settings, and the shared AppShellLayout.
 */
export function ProtectedAppLayout() {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const user = useAppSelector(selectCurrentUser);
  const initialized = useAppSelector(selectAuthInitialized);
  const role = useAppSelector(selectCurrentRole);
  const can = useCallback((permission: Permission) => hasPermission(role, permission), [role]);
  const [signedOut, setSignedOut] = useState(false);
  const settings = useAppSelector(selectUiSettings);

  if (!initialized) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50">
        <div className="size-8 animate-spin rounded-full border-3 border-slate-200 border-t-teal-700" />
      </div>
    );
  }

  if (!user) {
    // After an expired session the user returns to the same page with its filters. After "Sign out"
    // the next person may have another role, so they start from the dashboard.
    const from = signedOut ? undefined : location.pathname + location.search;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return (
    <AppShellLayout
      user={user}
      can={can}
      onLogout={() => {
        setSignedOut(true);
        dispatch(logout());
      }}
      collapsed={settings.sidebarCollapsed}
      onToggleCollapsed={() => dispatch(toggleSidebar())}
      headerActions={<NotificationCenterContainer />}
    >
      <ScrollRestoration />
      <RoleContext value={role}>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </RoleContext>
    </AppShellLayout>
  );
}
