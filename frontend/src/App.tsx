import { Bell, ChartColumn, House, PackagePlus, PencilLine, Refrigerator } from "lucide-react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AuthProvider } from "./auth/AuthProvider";
import { ProtectedRoute, PublicOnlyRoute } from "./auth/RouteGuards";
import { AppShell } from "./components/layout/AppShell";
import { ToastProvider } from "./components/ui/Toast";
import { DesignPreviewPage } from "./pages/DesignPreviewPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/Placeholder";
import { ProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";

const icon = "size-6";

// Placeholders are replaced by the real pages in their milestones.
const appRoutes: RouteObject[] = [
  {
    index: true,
    element: <PlaceholderPage title="Dashboard" description="What to eat first, at a glance." milestone="M4" icon={<House className={icon} />} />,
  },
  {
    path: "inventory",
    element: <PlaceholderPage title="My inventory" description="Everything in your fridge and pantry." milestone="M3" icon={<Refrigerator className={icon} />} />,
  },
  {
    path: "inventory/new",
    element: <PlaceholderPage title="Add food" description="Add a product manually or scan its barcode." milestone="M3" icon={<PackagePlus className={icon} />} />,
  },
  {
    path: "inventory/:foodId",
    element: <PlaceholderPage title="Edit food" description="Update details, or mark it as consumed or wasted." milestone="M3" icon={<PencilLine className={icon} />} />,
  },
  {
    path: "notifications",
    element: <PlaceholderPage title="Notifications" description="Reminders for food that expires soon." milestone="M4" icon={<Bell className={icon} />} />,
  },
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
    children: [{ path: "/", element: <AppShell />, children: appRoutes }],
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
