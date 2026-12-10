import { api } from "./api";

export type OrderItem = {
  productId: number;
  productName: string;
  description: string | null;
  price: number;
  quantity: number;
  imageUrl: string | null;
  size: string | null;
};

/** Where an order is delivered: a copy saved when it was placed. */
export type DeliveryAddress = {
  name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
};

export type Order = {
  orderId: number;
  /** 1, 2, 3... counted per user. orderId is the global database id used in URLs. */
  orderNumber: number;
  email: string;
  totalAmount: number;
  status: string;
  items: OrderItem[];
  orderDate: string | null;
  /** One entry per seller involved, so the customer can see who has shipped what. */
  shipments?: { sellerName: string; status: string | null; itemCount: number }[];
  deliveryAddress?: DeliveryAddress | null;
};

/** addressId = one of the customer's saved addresses; leave out to use their default. */
export async function placeOrder(addressId?: number) {
  const { data } = await api.post<Order>("/orders/place", addressId ? { addressId } : undefined);
  return data;
}

export async function getOrders() {
  const { data } = await api.get<Order[]>("/orders");
  return data;
}

export async function getOrder(orderId: number | string) {
  const { data } = await api.get<Order>(`/orders/${orderId}`);
  return data;
}

export async function cancelOrder(orderId: number) {
  const { data } = await api.put<Order>(`/orders/${orderId}/cancel`);
  return data;
}

// ---- Merchant side (backend answers 403 for customers) ----

export type MerchantOrder = {
  orderId: number;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  /** Who receives the parcel (can differ from the customer who ordered). */
  shippingName?: string | null;
  shippingAddress: string | null;
  shippingCity: string | null;
  shippingPincode: string | null;
  totalAmount: number;
  /** PLACED -> SHIPPED -> DELIVERED, or CANCELLED (very old orders can have no status) */
  status: string | null;
  items: OrderItem[];
  orderDate: string | null;
};

export type FulfilmentStatus = "SHIPPED" | "DELIVERED" | "CANCELLED";

export async function getMerchantOrders() {
  const { data } = await api.get<MerchantOrder[]>("/orders/merchant");
  return data;
}

export async function updateOrderStatus(orderId: number, status: FulfilmentStatus) {
  const { data } = await api.put<MerchantOrder>(`/orders/merchant/${orderId}/status`, { status });
  return data;
}
