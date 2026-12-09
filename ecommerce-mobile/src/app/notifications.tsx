import { Ionicons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";

import { PrimaryButton } from "@/components/PrimaryButton";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { PAGE_MAX_WIDTH } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from "@/services/notificationService";
import { formatDateTime } from "@/utils/format";

const ICONS: Record<string, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  NEW_ORDER: { name: "bag-add-outline", color: "#16A34A" },
  ORDER_UPDATE: { name: "cube-outline", color: "#1D4ED8" },
  ORDER_CANCELLED: { name: "close-circle-outline", color: Brand.error },
};

// The signed-in user's messages. Tapping one marks it read and opens what it is about.
export default function NotificationsScreen() {
  const router = useRouter();
  const { isMerchant } = useAuth();
  const { refresh: refreshBadge } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else if (!hasLoaded.current) setLoading(true);
      try {
        setItems(await getNotifications());
        setError(null);
        hasLoaded.current = true;
        refreshBadge();
      } catch (e) {
        setError(getErrorMessage(e, "Couldn't load your notifications."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshBadge],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = async (item: AppNotification) => {
    if (!item.seen) {
      // Mark it read on screen straight away; the server catches up in the background.
      setItems((prev) => prev?.map((n) => (n.id === item.id ? { ...n, seen: true } : n)) ?? prev);
      markNotificationRead(item.id)
        .then(refreshBadge)
        .catch(() => {});
    }
    if (isMerchant) {
      router.navigate("/merchant-orders");
    } else if (item.orderId) {
      router.push({ pathname: "/order/[id]", params: { id: String(item.orderId) } });
    }
  };

  const markAll = async () => {
    setItems((prev) => prev?.map((n) => ({ ...n, seen: true })) ?? prev);
    try {
      await markAllNotificationsRead();
    } catch {
      // The next refresh puts things right if this failed.
    }
    refreshBadge();
  };

  const unread = items?.filter((n) => !n.seen).length ?? 0;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Notifications",
          headerRight: () =>
            unread > 0 ? (
              <Pressable onPress={markAll} hitSlop={8}>
                <Text style={styles.markAll}>Mark all read</Text>
              </Pressable>
            ) : null,
        }}
      />
      {loading ? (
        <ActivityIndicator style={styles.center} />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <PrimaryButton title="Try again" onPress={() => load()} />
        </View>
      ) : (
        <FlatList
          data={items ?? []}
          keyExtractor={(n) => String(n.id)}
          contentContainerStyle={styles.list}
          refreshing={refreshing}
          onRefresh={() => load(true)}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Ionicons name="notifications-off-outline" size={44} color="#A1A1AA" />
              <Text style={styles.emptyTitle}>All caught up</Text>
              <Text style={styles.empty}>
                {isMerchant ? "New orders and cancellations will show up here." : "Updates about your orders will show up here."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const icon = ICONS[item.type] ?? ICONS.ORDER_UPDATE;
            return (
              <Pressable style={[styles.card, !item.seen && styles.cardUnread, styles.pointer]} onPress={() => open(item)}>
                <View style={[styles.iconWrap, { backgroundColor: `${icon.color}1A` }]}>
                  <Ionicons name={icon.name} size={22} color={icon.color} />
                </View>
                <View style={styles.body}>
                  <View style={styles.titleRow}>
                    <Text style={[styles.title, !item.seen && styles.titleUnread]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {!item.seen ? <View style={styles.dot} /> : null}
                  </View>
                  <Text style={styles.message}>{item.message}</Text>
                  <Text style={styles.time}>{formatDateTime(item.createdAt)}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  pointer: { cursor: "pointer" },
  list: { maxWidth: PAGE_MAX_WIDTH, width: "100%", alignSelf: "center", padding: 14, gap: 10, paddingBottom: 40 },
  markAll: { color: Brand.primary, fontWeight: "700", fontSize: 14 },
  card: { flexDirection: "row", gap: 12, backgroundColor: Brand.surface, borderRadius: 16, padding: 14 },
  cardUnread: { backgroundColor: "#F3FBDF" },
  iconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: "600", color: "#18181B" },
  titleUnread: { fontWeight: "800" },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Brand.error },
  message: { fontSize: 13, color: "#3F3F46", lineHeight: 19 },
  time: { fontSize: 11, color: "#71717A", marginTop: 2 },
  center: { marginTop: 40, alignItems: "center", gap: 12, padding: 24 },
  error: { color: Brand.error, fontSize: 14, textAlign: "center" },
  emptyWrap: { alignItems: "center", gap: 8, marginTop: 70, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: "#18181B" },
  empty: { textAlign: "center", color: "#71717A", fontSize: 14 },
});
