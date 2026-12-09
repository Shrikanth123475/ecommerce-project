import { api } from "./api";

export type AppNotification = {
  id: number;
  /** NEW_ORDER, ORDER_UPDATE or ORDER_CANCELLED */
  type: string;
  title: string;
  message: string;
  /** The order this is about (customers open it; sellers go to their Orders tab). */
  orderId: number | null;
  seen: boolean;
  createdAt: string | null;
};

export async function getNotifications() {
  const { data } = await api.get<AppNotification[]>("/notifications");
  return data;
}

export async function getUnreadCount() {
  const { data } = await api.get<{ count: number }>("/notifications/unread-count");
  return data.count;
}

export async function markNotificationRead(id: number) {
  await api.put(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead() {
  await api.put("/notifications/read-all");
}
