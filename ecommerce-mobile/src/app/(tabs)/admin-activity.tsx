import { Ionicons } from "@expo/vector-icons";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Pager } from "@/components/Pager";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScrollRow } from "@/components/ScrollRow";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import { getAuditLog, type AuditEntry } from "@/services/adminService";
import { formatDateTime } from "@/utils/format";

const GAP = 14;
const MAX_WIDTH = 1440;
const PAGE_SIZE = 5;

type Filter = "" | "PRODUCT" | "ORDER" | "SELLER";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "", label: "All" },
  { value: "PRODUCT", label: "Products" },
  { value: "ORDER", label: "Orders" },
  { value: "SELLER", label: "Sellers" },
];

const ACTIONS: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  PRODUCT_CREATED: { label: "Product added", icon: "add-circle-outline", color: "#16A34A" },
  PRODUCT_UPDATED: { label: "Product edited", icon: "create-outline", color: "#1D4ED8" },
  PRODUCT_DELETED: { label: "Product removed", icon: "trash-outline", color: Brand.error },
  ORDER_PLACED: { label: "Order placed", icon: "bag-handle-outline", color: "#16A34A" },
  ORDER_STATUS_CHANGED: { label: "Order status changed", icon: "swap-horizontal-outline", color: "#1D4ED8" },
  ORDER_CANCELLED: { label: "Order cancelled", icon: "close-circle-outline", color: Brand.error },
  SELLER_APPLIED: { label: "Seller applied", icon: "person-add-outline", color: "#D97706" },
  SELLER_APPROVED: { label: "Seller approved", icon: "checkmark-circle-outline", color: "#16A34A" },
  SELLER_REJECTED: { label: "Seller rejected or revoked", icon: "ban-outline", color: Brand.error },
};

// Admin activity trail: who changed what, newest first.
export default function AdminActivityScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { width, isDesktop } = useResponsive();
  const hPad = isDesktop ? 32 : 16;
  const columns = width < 700 ? 1 : width < 1100 ? 2 : 3;

  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("");
  const [page, setPage] = useState(1);
  const listRef = useRef<FlatList<AuditEntry | null>>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!hasLoaded.current) setLoading(true);
    try {
      setEntries(await getAuditLog(undefined, 300));
      setError(null);
      hasLoaded.current = true;
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load the activity."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isAdmin) load();
    }, [isAdmin, load]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (entries ?? []).filter((e) => {
      if (filter && e.entityType !== filter) return false;
      if (!q) return true;
      return [e.actor, e.details, ACTIONS[e.action]?.label ?? e.action].join(" ").toLowerCase().includes(q);
    });
  }, [entries, query, filter]);

  // 5 entries per page, newest first (the backend sends them that way). Clamp in case the list shrinks.
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(() => visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [visible, currentPage]);

  // Pad the last row so a lone card doesn't stretch across the whole width.
  const gridData = useMemo<(AuditEntry | null)[]>(() => {
    const filler = (columns - (pageItems.length % columns)) % columns;
    return [...pageItems, ...Array<null>(filler).fill(null)];
  }, [pageItems, columns]);

  const goToPage = (n: number) => {
    setPage(Math.min(Math.max(1, n), totalPages));
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  // Only admins can reach this screen from the tab bar, but guard direct links too.
  if (!isAdmin) return <Redirect href="/home" />;

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Admin";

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
        keyExtractor={(e, i) => (e ? String(e.id) : `filler-${i}`)}
        contentContainerStyle={[styles.list, { paddingHorizontal: hPad }]}
        refreshing={refreshing}
        onRefresh={() => load(true)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.sectionTitle}>{filter ? FILTERS.find((f) => f.value === filter)?.label : "Recent activity"}</Text>
            <Text style={styles.seeAll}>{visible.length} entries</Text>
          </View>
        }
        renderItem={({ item }) => (item ? <ActivityCard entry={item} /> : <View style={styles.filler} />)}
        ListFooterComponent={
          visible.length > PAGE_SIZE ? <Pager page={currentPage} pageSize={PAGE_SIZE} total={visible.length} onChange={goToPage} /> : undefined
        }
        ListEmptyComponent={<Text style={styles.empty}>{query.trim() ? "Nothing matches your search." : "No activity yet."}</Text>}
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
          <Pressable style={[styles.refresh, styles.pointer]} onPress={() => load(true)} accessibilityLabel="Refresh activity">
            <Ionicons name="refresh" size={20} color="#18181B" />
          </Pressable>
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
              placeholder="Search by person, action or detail"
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
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </ScrollRow>
      </View>

      <View style={[styles.column1, styles.flex]}>{renderBody()}</View>
    </SafeAreaView>
  );
}

function ActivityCard({ entry }: { entry: AuditEntry }) {
  const meta = ACTIONS[entry.action] ?? { label: entry.action, icon: "ellipse-outline" as const, color: "#71717A" };
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={[styles.iconWrap, { backgroundColor: `${meta.color}1A` }]}>
          <Ionicons name={meta.icon} size={20} color={meta.color} />
        </View>
        <View style={styles.cardTitleWrap}>
          <Text style={styles.action}>{meta.label}</Text>
          <Text style={styles.time}>{formatDateTime(entry.createdAt)}</Text>
        </View>
      </View>
      {entry.details ? <Text style={styles.details}>{entry.details}</Text> : null}
      <Text style={styles.actor} numberOfLines={1}>
        by {entry.actor}
      </Text>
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
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 14 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#18181B" },
  seeAll: { fontSize: 13, color: "#71717A", fontWeight: "600" },

  gridRow: { gap: GAP },
  filler: { flex: 1 },
  card: { flex: 1, backgroundColor: Brand.surface, borderRadius: 18, padding: 14, gap: 8, marginBottom: GAP },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  cardTitleWrap: { flex: 1 },
  action: { fontSize: 14, fontWeight: "800", color: "#18181B" },
  time: { fontSize: 11, color: "#71717A", marginTop: 1 },
  details: { fontSize: 13, color: "#3F3F46", lineHeight: 19, backgroundColor: "#fff", borderRadius: 12, padding: 10 },
  actor: { fontSize: 12, color: "#71717A" },

  center: { marginTop: 40, alignItems: "center", gap: 12, padding: 24 },
  error: { color: Brand.error, fontSize: 14, textAlign: "center" },
  empty: { textAlign: "center", color: "#878787", marginTop: 30 },
});
