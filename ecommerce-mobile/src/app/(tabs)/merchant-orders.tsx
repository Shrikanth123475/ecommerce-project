import { Ionicons } from "@expo/vector-icons";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ItemThumb } from "@/components/ItemThumb";
import { NotificationBell } from "@/components/NotificationBell";
import { Pager } from "@/components/Pager";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScrollRow } from "@/components/ScrollRow";
import { StatusBadge } from "@/components/StatusBadge";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import { getMerchantOrders, updateOrderStatus, type FulfilmentStatus, type MerchantOrder } from "@/services/orderService";
import { confirmAction } from "@/utils/confirm";
import { formatDate, formatPrice } from "@/utils/format";

const GAP = 14;
const MAX_WIDTH = 1440;
const PAGE_SIZE = 5;

const FILTERS = [
  { value: "", label: "All" },
  { value: "PLACED", label: "New" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
];

// Merchant orders (like Seller Hub / Seller Central): every customer's orders with the fulfilment steps
// New -> Shipped -> Delivered, or cancel a new order.
export default function MerchantOrdersScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, isMerchant } = useAuth();
  const { width, isDesktop } = useResponsive();
  const hPad = isDesktop ? 32 : 16;
  const columns = width < 700 ? 1 : width < 1100 ? 2 : 3;

  const [orders, setOrders] = useState<MerchantOrder[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const listRef = useRef<FlatList<MerchantOrder | null>>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!hasLoaded.current) setLoading(true);
    try {
      setOrders(await getMerchantOrders());
      setError(null);
      hasLoaded.current = true;
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load orders."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // New orders arrive while the merchant is elsewhere, so reload whenever this tab is shown.
  useFocusEffect(
    useCallback(() => {
      if (isMerchant) load();
    }, [isMerchant, load]),
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": orders?.length ?? 0, PLACED: 0, SHIPPED: 0, DELIVERED: 0, CANCELLED: 0 };
    for (const o of orders ?? []) if (o.status && o.status in c) c[o.status] += 1;
    return c;
  }, [orders]);

  const revenue = useMemo(
    () => (orders ?? []).filter((o) => o.status && o.status !== "CANCELLED").reduce((sum, o) => sum + (o.totalAmount ?? 0), 0),
    [orders],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(orders ?? [])]
      .sort((a, b) => b.orderId - a.orderId) // latest first
      .filter((o) => {
      if (filter && o.status !== filter) return false;
      if (!q) return true;
      const haystack = [`#${o.orderId}`, o.customerName, o.customerEmail, o.shippingCity, ...o.items.map((i) => i.productName)].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, query, filter]);

  // Show PAGE_SIZE orders at a time (latest first). The page is clamped in case the list shrinks.
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [visible, currentPage],
  );

  // Pad the last row so a lone card doesn't stretch across the whole width.
  const gridData = useMemo<(MerchantOrder | null)[]>(() => {
    const filler = (columns - (pageItems.length % columns)) % columns;
    return [...pageItems, ...Array<null>(filler).fill(null)];
  }, [pageItems, columns]);

  const goToPage = (n: number) => {
    setPage(Math.min(Math.max(1, n), totalPages));
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const change = useCallback(
    async (order: MerchantOrder, status: FulfilmentStatus) => {
      if (busyId !== null) return;
      if (status === "CANCELLED") {
        const ok = await confirmAction(
          "Cancel this order?",
          `Order #${order.orderId} will be cancelled and the items go back into stock.`,
          "Cancel order",
          "Keep order",
        );
        if (!ok) return;
      }
      setBusyId(order.orderId);
      try {
        const updated = await updateOrderStatus(order.orderId, status);
        setOrders((prev) => prev?.map((o) => (o.orderId === updated.orderId ? updated : o)) ?? prev);
        toast.show(
          status === "SHIPPED" ? "Marked as shipped" : status === "DELIVERED" ? "Marked as delivered" : "Order cancelled",
          "success",
        );
      } catch (e) {
        toast.show(getErrorMessage(e, "Couldn't update this order."), "error");
        load(true); // the order may have changed meanwhile (e.g. the customer cancelled it)
      } finally {
        setBusyId(null);
      }
    },
    [busyId, load, toast],
  );

  // Customers can't reach this screen from the tab bar, but guard direct links too.
  if (!isMerchant) return <Redirect href="/home" />;

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Merchant";
  const filtersActive = Boolean(filter) || Boolean(query.trim());
  const sectionTitle = FILTERS.find((f) => f.value === filter)?.label ?? "Orders";

  const renderBody = () => {
    if (loading) return <ActivityIndicator style={styles.center} />;
    if (error) {
      return (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <PrimaryButton title="Try again" onPress={() => load()} />
        </View>
      );
    }
    return (
      <FlatList
        ref={listRef}
        key={columns}
        data={gridData}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
        keyExtractor={(o, i) => (o ? String(o.orderId) : `filler-${i}`)}
        contentContainerStyle={[styles.list, { paddingHorizontal: hPad }]}
        refreshing={refreshing}
        onRefresh={() => load(true)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {filtersActive ? null : (
              <View style={[styles.banner, isDesktop && styles.bannerDesktop]}>
                <View style={styles.bannerText}>
                  <Text style={styles.bannerTitle}>Orders from your customers</Text>
                  <Text style={styles.bannerSub}>
                    {counts.PLACED > 0
                      ? `${counts.PLACED} new ${counts.PLACED === 1 ? "order is" : "orders are"} waiting to be shipped.`
                      : "You're all caught up. New orders will show up here."}
                  </Text>
                </View>
                <View style={styles.bannerStats}>
                  <Stat label="Total orders" value={String(counts[""])} />
                  <Stat label="To ship" value={String(counts.PLACED)} color="#FB923C" />
                  <Stat label="Revenue" value={formatPrice(revenue)} />
                </View>
              </View>
            )}
            <View style={styles.titleRow}>
              <Text style={styles.sectionTitle}>{filter ? sectionTitle : filtersActive ? "Results" : "All orders"}</Text>
              {filtersActive ? (
                <Pressable
                  onPress={() => {
                    setFilter("");
                    setQuery("");
                    setPage(1);
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.seeAll}>Clear</Text>
                </Pressable>
              ) : (
                <Text style={styles.seeAll}>{counts[""]} orders</Text>
              )}
            </View>
          </View>
        }
        renderItem={({ item }) =>
          item ? <OrderCard order={item} busy={busyId === item.orderId} onChange={change} /> : <View style={styles.filler} />
        }
        ListFooterComponent={
          visible.length > PAGE_SIZE ? (
            <Pager page={currentPage} pageSize={PAGE_SIZE} total={visible.length} onChange={goToPage} />
          ) : undefined
        }
        ListEmptyComponent={<Text style={styles.empty}>{filtersActive ? "No orders match your search." : "No orders yet."}</Text>}
      />
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.column1}>
        <View style={[styles.topRow, { paddingHorizontal: hPad }]}>
          <Pressable style={styles.greeting} onPress={() => router.navigate("/profile")}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{firstName.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.greetingText} numberOfLines={1}>
              Hey, {firstName}
            </Text>
          </Pressable>
          <View style={styles.headerButtons}>
            <NotificationBell />
            <Pressable style={[styles.refresh, styles.pointer]} onPress={() => load(true)} accessibilityLabel="Refresh orders">
              <Ionicons name="refresh" size={20} color="#18181B" />
            </Pressable>
          </View>
        </View>

        <View style={[styles.searchRow, { paddingHorizontal: hPad }]}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color="#71717A" />
            <TextInput
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                setPage(1);
              }}
              placeholder="Search by order #, customer or product"
              placeholderTextColor="#A1A1AA"
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
          </View>
        </View>

        <ScrollRow contentContainerStyle={[styles.chips, { paddingHorizontal: hPad }]}>
          {FILTERS.map((chip) => {
            const active = chip.value === filter;
            return (
              <Pressable key={chip.value || "all"} onPress={() => {
                  setFilter(chip.value);
                  setPage(1);
                }} style={[styles.chip, styles.pointer, active && styles.chipActive]}>
                {active ? <Ionicons name="sparkles" size={14} color={Brand.accent} /> : null}
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{`${chip.label} (${counts[chip.value] ?? 0})`}</Text>
              </Pressable>
            );
          })}
        </ScrollRow>
      </View>

      <View style={[styles.column1, styles.flex]}>{renderBody()}</View>
    </SafeAreaView>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function OrderCard({
  order,
  busy,
  onChange,
}: {
  order: MerchantOrder;
  busy: boolean;
  onChange: (order: MerchantOrder, status: FulfilmentStatus) => void;
}) {
  const place = [order.shippingCity, order.shippingPincode].filter(Boolean).join(" - ");
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View>
          <Text style={styles.orderId}>Order #{order.orderId}</Text>
          <Text style={styles.date}>{formatDate(order.orderDate) || "Date unknown"}</Text>
        </View>
        {order.status ? <StatusBadge status={order.status} /> : null}
      </View>

      <View style={styles.customer}>
        <Ionicons name="person-circle-outline" size={20} color="#71717A" />
        <View style={styles.customerText}>
          <Text style={styles.customerName} numberOfLines={1}>
            {order.customerName}
          </Text>
          {order.shippingName && order.shippingName !== order.customerName ? (
            <Text style={styles.customerLine}>Deliver to: {order.shippingName}</Text>
          ) : null}
          {order.customerPhone ? <Text style={styles.customerLine}>+91 {order.customerPhone}</Text> : null}
          {order.shippingAddress ? (
            <Text style={styles.customerLine} numberOfLines={2}>
              {[order.shippingAddress, place].filter(Boolean).join(", ")}
            </Text>
          ) : (
            <Text style={styles.customerLine}>{place || "No shipping address on file"}</Text>
          )}
        </View>
      </View>

      <View style={styles.items}>
        {order.items.map((item, index) => (
          <View key={`${item.productId}-${item.size ?? ""}-${index}`} style={styles.item}>
            <ItemThumb uri={item.imageUrl} size={48} />
            <View style={styles.itemText}>
              <Text style={styles.itemName} numberOfLines={2}>
                {item.productName}
              </Text>
              <Text style={styles.itemMeta}>
                Qty {item.quantity}
                {item.size ? ` · Size ${item.size}` : ""}
              </Text>
            </View>
            <Text style={styles.itemPrice}>{formatPrice(item.price * item.quantity)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>
          Total · {itemCount} {itemCount === 1 ? "item" : "items"}
        </Text>
        <Text style={styles.totalValue}>{formatPrice(order.totalAmount)}</Text>
      </View>

      {order.status === "PLACED" ? (
        <View style={styles.actions}>
          <Pressable style={[styles.primary, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onChange(order, "SHIPPED")}>
            {busy ? <ActivityIndicator color={Brand.onAccent} /> : <Text style={styles.primaryText}>Mark as shipped</Text>}
          </Pressable>
          <Pressable style={[styles.danger, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onChange(order, "CANCELLED")}>
            <Text style={styles.dangerText}>Cancel</Text>
          </Pressable>
        </View>
      ) : order.status === "SHIPPED" ? (
        <View style={styles.actions}>
          <Pressable style={[styles.primary, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onChange(order, "DELIVERED")}>
            {busy ? <ActivityIndicator color={Brand.onAccent} /> : <Text style={styles.primaryText}>Mark as delivered</Text>}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff" },
  flex: { flex: 1 },
  pointer: { cursor: "pointer" },
  column1: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" },

  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, gap: 10 },
  greeting: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 24, borderWidth: 1, borderColor: Brand.border, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, maxWidth: 220 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: Brand.accent, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: Brand.onAccent },
  greetingText: { fontSize: 15, fontWeight: "700", color: "#18181B", flexShrink: 1 },
  headerButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  refresh: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: Brand.border, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },

  searchRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Brand.surface, borderRadius: 26, paddingHorizontal: 16, height: 50 },
  searchInput: { flex: 1, fontSize: 15, color: "#18181B", height: 50 },

  chips: { gap: 10, paddingVertical: 14 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 22, backgroundColor: Brand.surface },
  chipActive: { backgroundColor: Brand.primary },
  chipText: { fontSize: 14, fontWeight: "600", color: "#3F3F46" },
  chipTextActive: { color: "#fff" },

  list: { paddingBottom: 24 },
  listHeader: { gap: 16, paddingBottom: 14 },
  banner: { backgroundColor: "#1F1B1B", borderRadius: 20, padding: 20, gap: 18 },
  bannerDesktop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 32 },
  bannerText: { flexShrink: 1, gap: 8, maxWidth: 520 },
  bannerTitle: { color: "#fff", fontSize: 26, fontWeight: "800" },
  bannerSub: { color: "#A1A1AA", fontSize: 14, lineHeight: 20 },
  bannerStats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, minWidth: 100, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center" },
  statValue: { fontSize: 26, fontWeight: "800", color: Brand.accent },
  statLabel: { fontSize: 12, color: "#D4D4D8", marginTop: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#18181B" },
  seeAll: { fontSize: 13, color: "#71717A", fontWeight: "600" },

  gridRow: { gap: GAP },
  filler: { flex: 1 },
  card: { flex: 1, backgroundColor: Brand.surface, borderRadius: 20, padding: 16, gap: 12, marginBottom: GAP },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  orderId: { fontSize: 16, fontWeight: "800", color: "#18181B" },
  date: { fontSize: 12, color: "#71717A", marginTop: 2 },

  customer: { flexDirection: "row", gap: 8, backgroundColor: "#fff", borderRadius: 14, padding: 12 },
  customerText: { flex: 1, gap: 2 },
  customerName: { fontSize: 14, fontWeight: "700", color: "#18181B" },
  customerLine: { fontSize: 12, color: "#52525B", lineHeight: 17 },

  items: { gap: 10 },
  item: { flexDirection: "row", alignItems: "center", gap: 10 },
  itemText: { flex: 1, gap: 2 },
  itemName: { fontSize: 13, fontWeight: "600", color: "#18181B" },
  itemMeta: { fontSize: 12, color: "#71717A" },
  itemPrice: { fontSize: 13, fontWeight: "700", color: "#18181B" },

  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: Brand.border, paddingTop: 12 },
  totalLabel: { fontSize: 13, color: "#52525B" },
  totalValue: { fontSize: 18, fontWeight: "800", color: "#18181B" },

  actions: { flexDirection: "row", gap: 8 },
  primary: { flex: 1.6, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: Brand.accent },
  primaryText: { fontSize: 14, fontWeight: "800", color: Brand.onAccent },
  danger: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: Brand.error, backgroundColor: "#fff" },
  dangerText: { fontSize: 14, fontWeight: "700", color: Brand.error },
  disabled: { opacity: 0.6 },

  center: { marginTop: 40, alignItems: "center", gap: 12, padding: 24 },
  error: { color: Brand.error, fontSize: 14, textAlign: "center" },
  empty: { textAlign: "center", color: "#878787", marginTop: 30 },
});
