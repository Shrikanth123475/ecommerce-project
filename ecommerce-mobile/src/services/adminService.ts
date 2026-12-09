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

// Admin only (the backend answers 403 for everyone else).
export async function getSellers() {
  const { data } = await api.get<Seller[]>("/admin/sellers");
  return data;
}

export async function setSellerStatus(id: number, status: "APPROVED" | "REJECTED") {
  const { data } = await api.put<Seller>(`/admin/sellers/${id}/status`, { status });
  return data;
}
