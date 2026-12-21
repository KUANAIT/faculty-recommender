import { createBrowserRouter, Link, Navigate } from "react-router";
import { RequireAdminGuard } from "@/features/auth";
import { AuthContainer, ProfileContainer } from "@/features/auth/ui";
import { AdminItemsContainer, CatalogContainer, ItemDetailsContainer } from "@/features/catalog/ui";
import { AdminRecommenderContainer, HistoryContainer } from "@/features/recommendations/ui";
import { AdminAnalyticsContainer, AdminNormsContainer } from "@/features/analytics/ui";
import { Button, Card } from "@/shared/ui";
import { ProtectedAppLayout } from "./layouts/ProtectedAppLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { RecommendationsPage } from "./pages/RecommendationsPage";

/*
 * INITIAL VERSION (Assignment 2 baseline): every page is imported statically, so all
 * features and Recharts end up in the entry bundle. Built only with `--mode baseline`.
 */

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

export const router = createBrowserRouter([
  { path: "/login", element: <AuthContainer mode="login" /> },
  { path: "/register", element: <AuthContainer mode="register" /> },
  {
    path: "/",
    Component: ProtectedAppLayout,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "recommendations", element: <RecommendationsPage /> },
      { path: "catalog", element: <CatalogContainer /> },
      { path: "items/:id", element: <ItemDetailsContainer /> },
      { path: "history", element: <HistoryContainer /> },
      { path: "profile", element: <ProfileContainer /> },
      {
        path: "admin",
        Component: RequireAdminGuard,
        children: [
          { index: true, element: <Navigate to="analytics" replace /> },
          { path: "analytics", element: <AdminAnalyticsContainer /> },
          { path: "items", element: <AdminItemsContainer /> },
          { path: "kpi-norms", element: <AdminNormsContainer /> },
          { path: "recommender", element: <AdminRecommenderContainer /> },
        ],
      },
      { path: "*", Component: NotFound },
    ],
  },
]);
