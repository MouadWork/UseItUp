import { createBrowserRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AuthProvider } from "./auth/AuthProvider";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/RouteGuards";
import { AppShell } from "./components/layout/AppShell";
import { FullPageSpinner } from "./components/ui/States";
import { ToastProvider } from "./components/ui/Toast";
import { NotificationsProvider } from "./notifications/NotificationsProvider";

/**
 * Every page is loaded on demand (code splitting), so the first download only
 * contains the app shell, routing and authentication. Heavy libraries stay in
 * their pages' chunks: Recharts (Impact) and ZXing (barcode scanner).
 */
const page = (load: () => Promise<{ Component: React.ComponentType }>): Pick<RouteObject, "lazy"> => ({
  lazy: load,
});

const appRoutes: RouteObject[] = [
  { index: true, ...page(async () => ({ Component: (await import("./pages/DashboardPage")).DashboardPage })) },
  { path: "inventory", ...page(async () => ({ Component: (await import("./pages/InventoryPage")).InventoryPage })) },
  { path: "inventory/new", ...page(async () => ({ Component: (await import("./pages/AddFoodPage")).AddFoodPage })) },
  { path: "inventory/:foodId", ...page(async () => ({ Component: (await import("./pages/EditFoodPage")).EditFoodPage })) },
  { path: "notifications", ...page(async () => ({ Component: (await import("./pages/NotificationsPage")).NotificationsPage })) },
  { path: "impact", ...page(async () => ({ Component: (await import("./pages/ImpactPage")).ImpactPage })) },
  { path: "profile", ...page(async () => ({ Component: (await import("./pages/ProfilePage")).ProfilePage })) },
  ...(import.meta.env.DEV
    ? [{ path: "design", ...page(async () => ({ Component: (await import("./pages/DesignPreviewPage")).DesignPreviewPage })) }]
    : []),
  { path: "*", ...page(async () => ({ Component: (await import("./pages/NotFoundPage")).NotFoundPage })) },
];

const router = createBrowserRouter([
  {
    // Shown while the first page's code is downloading.
    hydrateFallbackElement: <FullPageSpinner label="Loading UseItUp" />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: "/login", ...page(async () => ({ Component: (await import("./pages/LoginPage")).LoginPage })) },
          { path: "/register", ...page(async () => ({ Component: (await import("./pages/RegisterPage")).RegisterPage })) },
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
