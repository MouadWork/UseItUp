/** Typed wrappers for every backend endpoint. */
import type {
  AppNotification,
  Currency,
  DashboardSummary,
  Food,
  FoodFilters,
  FoodInput,
  FoodList,
  FoodUpdate,
  Impact,
  ImpactPeriod,
  NotificationList,
  ProductLookup,
  Profile,
  ProfileUpdate,
} from "../types/api";
import { apiRequest } from "./api";

type Opts = { signal?: AbortSignal };
const enc = encodeURIComponent;

export const api = {
  health: (o?: Opts) => apiRequest<{ status: string }>("/api/health", { auth: false, ...o }),
  currencies: (o?: Opts) => apiRequest<Currency[]>("/api/currencies", { auth: false, ...o }),

  me: (o?: Opts) => apiRequest<Profile>("/api/users/me", o),
  updateMe: (body: ProfileUpdate) => apiRequest<Profile>("/api/users/me", { method: "PATCH", body }),

  listFoods: (filters: FoodFilters = {}, o?: Opts) =>
    apiRequest<FoodList>("/api/foods", { query: { ...filters }, ...o }),
  getFood: (id: string, o?: Opts) => apiRequest<Food>(`/api/foods/${enc(id)}`, o),
  createFood: (body: FoodInput) => apiRequest<Food>("/api/foods", { method: "POST", body }),
  updateFood: (id: string, body: FoodUpdate) =>
    apiRequest<Food>(`/api/foods/${enc(id)}`, { method: "PATCH", body }),
  deleteFood: (id: string) => apiRequest<void>(`/api/foods/${enc(id)}`, { method: "DELETE" }),
  consumeFood: (id: string) => apiRequest<Food>(`/api/foods/${enc(id)}/consume`, { method: "POST" }),
  wasteFood: (id: string) => apiRequest<Food>(`/api/foods/${enc(id)}/waste`, { method: "POST" }),

  dashboard: (o?: Opts) => apiRequest<DashboardSummary>("/api/dashboard/summary", o),
  impact: (period: ImpactPeriod, o?: Opts) =>
    apiRequest<Impact>("/api/dashboard/impact", { query: { period }, ...o }),

  notifications: (o?: Opts) => apiRequest<NotificationList>("/api/notifications", o),
  markNotificationRead: (id: string) =>
    apiRequest<AppNotification>(`/api/notifications/${enc(id)}/read`, { method: "PATCH" }),

  lookupBarcode: (barcode: string, o?: Opts) =>
    apiRequest<ProductLookup>(`/api/products/barcode/${enc(barcode)}`, o),
};
