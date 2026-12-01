import { Bell, ChartColumn, House, PackagePlus, PencilLine, Refrigerator, UserRound } from "lucide-react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";

import { AppShell } from "./components/layout/AppShell";
import { ToastProvider } from "./components/ui/Toast";
import { AuthPlaceholderPage } from "./pages/AuthPlaceholder";
import { DesignPreviewPage } from "./pages/DesignPreviewPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaceholderPage } from "./pages/Placeholder";

const icon = "size-6";

// M1: layout + navigation skeleton. Route protection is added in M2,
// and each placeholder is replaced by the real page in its milestone.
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
  {
    path: "profile",
    element: <PlaceholderPage title="Profile & settings" description="Your name, time zone and currency." milestone="M6" icon={<UserRound className={icon} />} />,
  },
  ...(import.meta.env.DEV ? [{ path: "design", element: <DesignPreviewPage /> }] : []),
  { path: "*", element: <NotFoundPage /> },
];

const router = createBrowserRouter([
  { path: "/login", element: <AuthPlaceholderPage mode="login" /> },
  { path: "/register", element: <AuthPlaceholderPage mode="register" /> },
  { path: "/", element: <AppShell />, children: appRoutes },
]);

export function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  );
}
