import { Ionicons } from "@expo/vector-icons";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Pager } from "@/components/Pager";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScrollRow } from "@/components/ScrollRow";
import { StatusBadge } from "@/components/StatusBadge";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import { getSellers, setSellerStatus, type Seller } from "@/services/adminService";
import { confirmAction } from "@/utils/confirm";

const GAP = 14;
const MAX_WIDTH = 1440;
const PAGE_SIZE = 5;

const FILTERS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "", label: "All" },
];

// Admin home: review seller applications and manage who is allowed to sell.
export default function AdminScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, isAdmin } = useAuth();
  const { width, isDesktop } = useResponsive();
  const hPad = isDesktop ? 32 : 16;
  const columns = width < 700 ? 1 : width < 1100 ? 2 : 3;

  const [sellers, setSellers] = useState<Seller[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // The admin's first job is the waiting applications, so start there.
  const [filter, setFilter] = useState("PENDING");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const listRef = useRef<FlatList<Seller | null>>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!hasLoaded.current) setLoading(true);
    try {
      setSellers(await getSellers());
      setError(null);
      hasLoaded.current = true;
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load sellers."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // New applications arrive while the admin is elsewhere, so reload whenever this tab is shown.
  useFocusEffect(
    useCallback(() => {
      if (isAdmin) load();
    }, [isAdmin, load]),
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { "": sellers?.length ?? 0, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const s of sellers ?? []) c[s.status] += 1;
    return c;
  }, [sellers]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (sellers ?? []).filter((s) => {
      if (filter && s.status !== filter) return false;
      if (!q) return true;
      return [s.storeName, s.name, s.email, s.city].join(" ").toLowerCase().includes(q);
    });
  }, [sellers, query, filter]);

  // 5 sellers per page. Clamp the page in case the list shrinks (e.g. after approving one).
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(() => visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE), [visible, currentPage]);

  // Pad the last row so a lone card doesn't stretch across the whole width.
  const gridData = useMemo<(Seller | null)[]>(() => {
    const filler = (columns - (pageItems.length % columns)) % columns;
    return [...pageItems, ...Array<null>(filler).fill(null)];
  }, [pageItems, columns]);

  const goToPage = (n: number) => {
    setPage(Math.min(Math.max(1, n), totalPages));
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const decide = useCallback(
    async (seller: Seller, status: "APPROVED" | "REJECTED") => {
      if (busyId !== null) return;
      const storeLabel = seller.storeName || seller.name;
      if (status === "REJECTED") {
        const revoke = seller.status === "APPROVED";
        const ok = await confirmAction(
          revoke ? "Revoke seller access?" : "Reject this application?",
          revoke
            ? `${storeLabel} will no longer be able to manage products or orders. Their listings stay visible to customers.`
            : `${storeLabel} will not be able to sell on ShopEase.`,
          revoke ? "Revoke access" : "Reject",
          "Cancel",
        );
        if (!ok) return;
      }
      setBusyId(seller.id);
      try {
        const updated = await setSellerStatus(seller.id, status);
        setSellers((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? prev);
        toast.show(status === "APPROVED" ? `${storeLabel} approved` : `${storeLabel} rejected`, "success");
      } catch (e) {
        toast.show(getErrorMessage(e, "Couldn't update this seller."), "error");
      } finally {
        setBusyId(null);
      }
    },
    [busyId, toast],
  );

  // Only admins can reach this screen from the tab bar, but guard direct links too.
  if (!isAdmin) return <Redirect href="/home" />;

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Admin";
  const filtersActive = filter !== "" || Boolean(query.trim());
  const sectionTitle = FILTERS.find((f) => f.value === filter)?.label ?? "Sellers";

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
        keyExtractor={(s, i) => (s ? String(s.id) : `filler-${i}`)}
        contentContainerStyle={[styles.list, { paddingHorizontal: hPad }]}
        refreshing={refreshing}
        onRefresh={() => load(true)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <View style={[styles.banner, isDesktop && styles.bannerDesktop]}>
              <View style={styles.bannerText}>
                <Text style={styles.bannerTitle}>Seller approvals</Text>
                <Text style={styles.bannerSub}>
                  {counts.PENDING > 0
                    ? `${counts.PENDING} ${counts.PENDING === 1 ? "application is" : "applications are"} waiting for your review.`
                    : "No applications are waiting. New ones will show up here."}
                </Text>
              </View>
              <View style={styles.bannerStats}>
                <Stat label="Pending" value={counts.PENDING} color="#FB923C" />
                <Stat label="Approved" value={counts.APPROVED} />
                <Stat label="Rejected" value={counts.REJECTED} color="#F87171" />
              </View>
            </View>
            <View style={styles.titleRow}>
              <Text style={styles.sectionTitle}>{filter ? sectionTitle : query.trim() ? "Results" : "All sellers"}</Text>
              {filtersActive ? (
                <Pressable
                  onPress={() => {
                    setFilter("");
                    setQuery("");
                    setPage(1);
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.seeAll}>Show all</Text>
                </Pressable>
              ) : (
                <Text style={styles.seeAll}>{counts[""]} sellers</Text>
              )}
            </View>
          </View>
        }
        renderItem={({ item }) => (item ? <SellerCard seller={item} busy={busyId === item.id} onDecide={decide} /> : <View style={styles.filler} />)}
        ListFooterComponent={
          visible.length > PAGE_SIZE ? <Pager page={currentPage} pageSize={PAGE_SIZE} total={visible.length} onChange={goToPage} /> : undefined
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {query.trim() ? "No sellers match your search." : filter === "PENDING" ? "No applications waiting for review." : "Nothing here yet."}
          </Text>
        }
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
          <Pressable style={[styles.refresh, styles.pointer]} onPress={() => load(true)} accessibilityLabel="Refresh sellers">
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
              placeholder="Search by store, name, email or city"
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

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SellerCard({
  seller,
  busy,
  onDecide,
}: {
  seller: Seller;
  busy: boolean;
  onDecide: (seller: Seller, status: "APPROVED" | "REJECTED") => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardTitleWrap}>
          <Text style={styles.storeName} numberOfLines={1}>
            {seller.storeName || seller.name}
          </Text>
          <Text style={styles.owner} numberOfLines={1}>
            {seller.storeName ? `by ${seller.name}` : "Store name not set"}
          </Text>
        </View>
        <StatusBadge status={seller.status} />
      </View>

      <View style={styles.details}>
        <Detail icon="mail-outline" text={seller.email} />
        {seller.phone ? <Detail icon="call-outline" text={`+91 ${seller.phone}`} /> : null}
        {seller.city ? <Detail icon="location-outline" text={seller.city} /> : null}
      </View>

      {seller.status === "PENDING" ? (
        <View style={styles.actions}>
          <Pressable style={[styles.primary, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onDecide(seller, "APPROVED")}>
            {busy ? <ActivityIndicator color={Brand.onAccent} /> : <Text style={styles.primaryText}>Approve</Text>}
          </Pressable>
          <Pressable style={[styles.danger, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onDecide(seller, "REJECTED")}>
            <Text style={styles.dangerText}>Reject</Text>
          </Pressable>
        </View>
      ) : seller.status === "APPROVED" ? (
        <View style={styles.actions}>
          <Pressable style={[styles.danger, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onDecide(seller, "REJECTED")}>
            <Text style={styles.dangerText}>Revoke access</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.actions}>
          <Pressable style={[styles.primary, styles.pointer, busy && styles.disabled]} disabled={busy} onPress={() => onDecide(seller, "APPROVED")}>
            {busy ? <ActivityIndicator color={Brand.onAccent} /> : <Text style={styles.primaryText}>Approve</Text>}
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Detail({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.detail}>
      <Ionicons name={icon} size={16} color="#71717A" />
      <Text style={styles.detailText} numberOfLines={1}>
        {text}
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
  listHeader: { gap: 16, paddingBottom: 14 },
  banner: { backgroundColor: "#1F1B1B", borderRadius: 20, padding: 20, gap: 18 },
  bannerDesktop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 32 },
  bannerText: { flexShrink: 1, gap: 8, maxWidth: 520 },
  bannerTitle: { color: "#fff", fontSize: 26, fontWeight: "800" },
  bannerSub: { color: "#A1A1AA", fontSize: 14, lineHeight: 20 },
  bannerStats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, minWidth: 90, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center" },
  statValue: { fontSize: 28, fontWeight: "800", color: Brand.accent },
  statLabel: { fontSize: 12, color: "#D4D4D8", marginTop: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#18181B" },
  seeAll: { fontSize: 13, color: "#71717A", fontWeight: "600" },

  gridRow: { gap: GAP },
  filler: { flex: 1 },
  card: { flex: 1, backgroundColor: Brand.surface, borderRadius: 20, padding: 16, gap: 12, marginBottom: GAP },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  cardTitleWrap: { flex: 1 },
  storeName: { fontSize: 16, fontWeight: "800", color: "#18181B" },
  owner: { fontSize: 12, color: "#71717A", marginTop: 2 },
  details: { gap: 6, backgroundColor: "#fff", borderRadius: 14, padding: 12 },
  detail: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailText: { flex: 1, fontSize: 13, color: "#3F3F46" },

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
