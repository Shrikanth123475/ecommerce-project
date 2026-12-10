import { api } from "./api";

export type SellerStatus = "PENDING" | "APPROVED" | "REJECTED";

export type Seller = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  storeName: string | null;
  city: string | null;
  status: SellerStatus;
};

export type AuditEntry = {
  id: number;
  createdAt: string | null;
  /** Email of who did it. */
  actor: string;
  /** e.g. PRODUCT_CREATED, ORDER_STATUS_CHANGED, SELLER_APPROVED */
  action: string;
  /** PRODUCT, ORDER or SELLER */
  entityType: string;
  entityId: number | null;
  details: string | null;
};

// Admin only (the backend answers 403 for everyone else).
export async function getSellers() {
  const { data } = await api.get<Seller[]>("/admin/sellers");
  return data;
}

export async function getAuditLog(type?: "PRODUCT" | "ORDER" | "SELLER", limit = 100) {
  const { data } = await api.get<AuditEntry[]>("/admin/audit", { params: { type: type || undefined, limit } });
  return data;
}

export async function setSellerStatus(id: number, status: "APPROVED" | "REJECTED") {
  const { data } = await api.put<Seller>(`/admin/sellers/${id}/status`, { status });
  return data;
}

// ---- analytics dashboard ----

export type Kpis = {
  revenue: number;
  orders: number;
  avgOrderValue: number;
  itemsSold: number;
  customers: number;
  cancelledOrders: number;
  activeMerchants: number;
};

export type Analytics = {
  days: number;
  from: string;
  to: string;
  kpis: Kpis;
  /** Same numbers for the period just before, to show the change. */
  previous: Kpis;
  daily: { date: string; orders: number; revenue: number }[];
  /** Last 12 months, oldest first ("2026-12"). */
  monthly: { month: string; orders: number; revenue: number }[];
  statuses: { status: string; count: number }[];
  merchants: { id: number; name: string; orders: number; items: number; revenue: number; cancelled: number }[];
  merchantMonthly: { months: string[]; series: { name: string; values: number[] }[] };
  topProducts: { id: number; name: string; units: number; revenue: number }[];
  categories: { category: string; units: number; revenue: number }[];
};

export async function getAnalytics(days: number) {
  const { data } = await api.get<Analytics>("/admin/analytics", { params: { days } });
  return data;
}
