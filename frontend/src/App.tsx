import { ChartColumn } from "lucide-react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AuthProvider } from "./auth/AuthProvider";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/RouteGuards";
import { AppShell } from "./components/layout/AppShell";
import { ToastProvider } from "./components/ui/Toast";
import { NotificationsProvider } from "./notifications/NotificationsProvider";
import { AddFoodPage } from "./pages/AddFoodPage";
import { DashboardPage } from "./pages/DashboardPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { DesignPreviewPage } from "./pages/DesignPreviewPage";
import { EditFoodPage } from "./pages/EditFoodPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/Placeholder";
import { ProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";

const icon = "size-6";

// Placeholders are replaced by the real pages in their milestones.
const appRoutes: RouteObject[] = [
  { index: true, element: <DashboardPage /> },
  { path: "inventory", element: <InventoryPage /> },
  { path: "inventory/new", element: <AddFoodPage /> },
  { path: "inventory/:foodId", element: <EditFoodPage /> },
  { path: "notifications", element: <NotificationsPage /> },
  {
    path: "impact",
    element: <PlaceholderPage title="Impact" description="Food and money you've saved." milestone="M5" icon={<ChartColumn className={icon} />} />,
  },
  { path: "profile", element: <ProfilePage /> },
  ...(import.meta.env.DEV ? [{ path: "design", element: <DesignPreviewPage /> }] : []),
  { path: "*", element: <NotFoundPage /> },
];

const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        element: (
          <NotificationsProvider>
            <AppShell />
          </NotificationsProvider>
        ),
        children: appRoutes,
      },
    ],
  },
]);

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ToastProvider>
  );
}
