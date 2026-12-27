import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Link, Navigate, type RouteObject } from "react-router";
import { RequirePermission } from "@/features/auth";
import { Button, Card, PageLoader } from "@/shared/ui";
import { ProtectedAppLayout } from "./layouts/ProtectedAppLayout";

const AuthContainer = lazy(() =>
  import("@/features/auth/ui").then((m) => ({ default: m.AuthContainer })),
);
const ProfileContainer = lazy(() =>
  import("@/features/auth/ui").then((m) => ({ default: m.ProfileContainer })),
);
const CatalogContainer = lazy(() =>
  import("@/features/catalog/ui").then((m) => ({ default: m.CatalogContainer })),
);
const ItemDetailsContainer = lazy(() =>
  import("@/features/catalog/ui").then((m) => ({ default: m.ItemDetailsContainer })),
);
const AdminItemsContainer = lazy(() =>
  import("@/features/catalog/ui").then((m) => ({ default: m.AdminItemsContainer })),
);
const HistoryContainer = lazy(() =>
  import("@/features/recommendations/ui").then((m) => ({ default: m.HistoryContainer })),
);
const AdminRecommenderContainer = lazy(() =>
  import("@/features/recommendations/ui").then((m) => ({
    default: m.AdminRecommenderContainer,
  })),
);
const AdminAnalyticsContainer = lazy(() =>
  import("@/features/analytics/ui").then((m) => ({ default: m.AdminAnalyticsContainer })),
);
const AdminNormsContainer = lazy(() =>
  import("@/features/analytics/ui").then((m) => ({ default: m.AdminNormsContainer })),
);
const UsersPage = lazy(() =>
  import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })),
);
const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const RecommendationsPage = lazy(() =>
  import("./pages/RecommendationsPage").then((m) => ({ default: m.RecommendationsPage })),
);

function AuthFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#f7f8fa]">
      <div className="size-8 animate-spin rounded-full border-3 border-slate-200 border-t-teal-700" />
    </div>
  );
}

function withAuthSuspense(node: ReactNode) {
  return <Suspense fallback={<AuthFallback />}>{node}</Suspense>;
}

function withPageSuspense(node: ReactNode) {
  return <Suspense fallback={<PageLoader />}>{node}</Suspense>;
}

function NotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center">
      <Card className="max-w-md p-10 text-center">
        <p className="text-6xl font-bold text-teal-700">404</p>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-500">
          The page you requested does not exist or has moved.
        </p>
        <Link to="/">
          <Button className="mt-6">Back to dashboard</Button>
        </Link>
      </Card>
    </div>
  );
}

/** Exported separately so tests can mount the real route table in a memory router. */
export const routes: RouteObject[] = [
  { path: "/login", element: withAuthSuspense(<AuthContainer mode="login" />) },
  { path: "/register", element: withAuthSuspense(<AuthContainer mode="register" />) },
  {
    path: "/",
    Component: ProtectedAppLayout,
    children: [
      { index: true, element: withPageSuspense(<DashboardPage />) },
      { path: "recommendations", element: withPageSuspense(<RecommendationsPage />) },
      { path: "catalog", element: withPageSuspense(<CatalogContainer />) },
      { path: "items/:id", element: withPageSuspense(<ItemDetailsContainer />) },
      { path: "history", element: withPageSuspense(<HistoryContainer />) },
      { path: "profile", element: withPageSuspense(<ProfileContainer />) },
      {
        path: "admin",
        element: <RequirePermission permission="admin:access" />,
        children: [
          { index: true, element: <Navigate to="analytics" replace /> },
          {
            element: <RequirePermission permission="analytics:view" />,
            children: [{ path: "analytics", element: withPageSuspense(<AdminAnalyticsContainer />) }],
          },
          {
            element: <RequirePermission permission="items:edit" />,
            children: [{ path: "items", element: withPageSuspense(<AdminItemsContainer />) }],
          },
          {
            element: <RequirePermission permission="norms:view" />,
            children: [{ path: "kpi-norms", element: withPageSuspense(<AdminNormsContainer />) }],
          },
          {
            element: <RequirePermission permission="recommender:manage" />,
            children: [{ path: "recommender", element: withPageSuspense(<AdminRecommenderContainer />) }],
          },
          {
            element: <RequirePermission permission="users:manage" />,
            children: [{ path: "users", element: withPageSuspense(<UsersPage />) }],
          },
        ],
      },
      { path: "*", Component: NotFound },
    ],
  },
];

export const router = createBrowserRouter(routes);
