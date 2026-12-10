import { Ionicons } from "@expo/vector-icons";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  ChartCard,
  ColumnChart,
  KpiTile,
  LineChart,
  OTHER_GRAY,
  RankedBars,
  SegmentedBar,
  SERIES,
  StackedColumns,
  fmtCount,
  fmtMoney,
  type Segment,
} from "@/components/charts";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScrollRow } from "@/components/ScrollRow";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getAnalytics, type Analytics, type Kpis } from "@/services/adminService";
import { getErrorMessage } from "@/services/api";
import { formatPrice } from "@/utils/format";

const MAX_WIDTH = 1440;
const GAP = 14;

const RANGES = [
  { days: 7, label: "7 days", note: "vs prev 7 days" },
  { days: 30, label: "30 days", note: "vs prev 30 days" },
  { days: 90, label: "90 days", note: "vs prev 90 days" },
  { days: 365, label: "12 months", note: "vs prev 12 months" },
];

// "2026-12-10" -> a local date (not UTC, so the day never shifts).
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const parseMonth = (s: string) => {
  const [y, m] = s.split("-").map(Number);
  return new Date(y, m - 1, 1);
};
const dayShort = (s: string) => parseDay(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const dayYear = (s: string) => parseDay(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dayFull = (s: string) => parseDay(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const MONTHS_3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthShort = (s: string) => MONTHS_3[parseMonth(s).getMonth()];
const monthFull = (s: string) => parseMonth(s).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Change versus the period before. null = nothing to compare with (the earlier period had none).
const pct = (cur: number, prev: number) => (prev === 0 ? (cur === 0 ? 0 : null) : ((cur - prev) / prev) * 100);
const rate = (k: Kpis) => (k.orders === 0 ? 0 : (k.cancelledOrders / k.orders) * 100);

const STATUS_STYLE: Record<string, { color: string; icon: Segment["icon"]; label: string }> = {
  DELIVERED: { color: "#0AAC23", icon: "checkmark-circle", label: "Delivered" },
  SHIPPED: { color: SERIES[0], icon: "cube", label: "Shipped" },
  PLACED: { color: OTHER_GRAY, icon: "time", label: "Placed" },
  CANCELLED: { color: "#DC3C3D", icon: "close-circle", label: "Cancelled" },
};

// Admin analytics: orders, revenue, merchants and products over time.
export default function AdminAnalyticsScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { width, isDesktop } = useResponsive();
  const hPad = isDesktop ? 32 : 16;
  const twoCols = width >= 900;

  const [days, setDays] = useState(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(
    async (range: number, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else if (!hasLoaded.current) setLoading(true);
      try {
        setData(await getAnalytics(range));
        setError(null);
        hasLoaded.current = true;
      } catch (e) {
        setError(getErrorMessage(e, "Couldn't load the analytics."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  // Every time the tab is opened or the range changes. The old charts stay on screen (dimmed) while it reloads.
  useFocusEffect(
    useCallback(() => {
      if (isAdmin) load(days);
    }, [isAdmin, days, load]),
  );

  const range = RANGES.find((r) => r.days === days) ?? RANGES[1];

  const view = useMemo(() => {
    if (!data) return null;
    // A year of daily points is just noise, so long ranges are grouped into weeks (7 days each).
    const weekly = data.days > 90;
    const points = weekly
      ? Array.from({ length: Math.ceil(data.daily.length / 7) }, (_, w) => {
          const chunk = data.daily.slice(w * 7, w * 7 + 7);
          return { date: chunk[0].date, orders: chunk.reduce((a, d) => a + d.orders, 0), revenue: chunk.reduce((a, d) => a + d.revenue, 0) };
        })
      : data.daily;
    const label = (date: string) => (weekly ? `Week of ${dayShort(date)}` : dayFull(date));
    const dailyOrders = points.map((d) => ({ label: label(d.date), short: dayShort(d.date), value: d.orders }));
    const dailyRevenue = points.map((d) => ({ label: label(d.date), short: dayShort(d.date), value: d.revenue }));
    const monthlyOrders = data.monthly.map((m) => ({ label: monthFull(m.month), short: monthShort(m.month), value: m.orders }));
    const monthlyRevenue = data.monthly.map((m) => ({ label: monthFull(m.month), short: monthShort(m.month), value: m.revenue }));
    const stackMonths = data.merchantMonthly.months.map((m) => ({ label: monthFull(m), short: monthShort(m) }));
    const stack = data.merchantMonthly.series.map((s, i) => ({ name: s.name, values: s.values, color: s.name === "Other" ? OTHER_GRAY : SERIES[i % SERIES.length] }));
    const counts = new Map(data.statuses.map((s) => [s.status, s.count]));
    const known = Object.keys(STATUS_STYLE);
    const segments: Segment[] = known.map((k) => ({ name: STATUS_STYLE[k].label, value: counts.get(k) ?? 0, color: STATUS_STYLE[k].color, icon: STATUS_STYLE[k].icon }));
    const otherCount = data.statuses.filter((s) => !known.includes(s.status)).reduce((a, s) => a + s.count, 0);
    if (otherCount > 0) segments.push({ name: "Other", value: otherCount, color: "#C2C2C2", icon: "ellipse" });
    return { weekly, dailyOrders, dailyRevenue, monthlyOrders, monthlyRevenue, stackMonths, stack, segments };
  }, [data]);

  if (!isAdmin) return <Redirect href="/home" />;

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Admin";
  const cardStyle = { flexBasis: twoCols ? "48.8%" : "100%", flexGrow: 1 } as const;
  const kpiBasis = width >= 1100 ? "15.5%" : width >= 700 ? "31.5%" : "48%";

  const renderBody = () => {
    if (loading && !data) return <ActivityIndicator style={styles.center} />;
    if (error && !data) {
      return (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <PrimaryButton title="Try again" onPress={() => load(days)} />
        </View>
      );
    }
    if (!data || !view) return null;
    const k = data.kpis;
    const p = data.previous;
    const note = range.note;

    return (
      <ScrollView
        contentContainerStyle={[styles.body, { paddingHorizontal: hPad }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(days, true)} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.stack, loading && styles.dim]}>
          {error ? <Text style={styles.error}>{error}</Text> : null}

          {/* One hero number, then the supporting KPIs. */}
          <KpiTile hero label="Revenue" value={formatPrice(k.revenue)} deltaPct={pct(k.revenue, p.revenue)} deltaNote={note} icon="cash-outline" />
          <View style={styles.wrapRow}>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Orders" value={fmtCount(k.orders)} deltaPct={pct(k.orders, p.orders)} deltaNote={note} icon="receipt-outline" />
            </View>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Avg order value" value={formatPrice(k.avgOrderValue)} deltaPct={pct(k.avgOrderValue, p.avgOrderValue)} deltaNote={note} icon="pricetag-outline" />
            </View>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Customers" value={fmtCount(k.customers)} deltaPct={pct(k.customers, p.customers)} deltaNote={note} icon="people-outline" />
            </View>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Items sold" value={fmtCount(k.itemsSold)} deltaPct={pct(k.itemsSold, p.itemsSold)} deltaNote={note} icon="cube-outline" />
            </View>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Cancellation rate" value={`${rate(k).toFixed(1)}%`} deltaPct={pct(rate(k), rate(p))} upIsGood={false} deltaNote={note} icon="close-circle-outline" />
            </View>
            <View style={{ flexBasis: kpiBasis, flexGrow: 1 }}>
              <KpiTile label="Active merchants" value={fmtCount(k.activeMerchants)} deltaPct={pct(k.activeMerchants, p.activeMerchants)} deltaNote={note} icon="storefront-outline" />
            </View>
          </View>

          <Text style={styles.sectionTitle}>{view.weekly ? "Week by week" : "Day by day"}</Text>
          <View style={styles.wrapRow}>
            <ChartCard style={cardStyle} title={view.weekly ? "Orders per week" : "Orders per day"} subtitle={`${range.label}, all orders placed`}>
              <LineChart data={view.dailyOrders} format={fmtCount} integer unit="orders" />
            </ChartCard>
            <ChartCard style={cardStyle} title={view.weekly ? "Revenue per week" : "Revenue per day"} subtitle="Cancelled orders left out">
              <LineChart data={view.dailyRevenue} format={fmtMoney} />
            </ChartCard>
          </View>

          <Text style={styles.sectionTitle}>Month by month</Text>
          <View style={styles.wrapRow}>
            <ChartCard style={cardStyle} title="Orders per month" subtitle="Last 12 months">
              <ColumnChart data={view.monthlyOrders} format={fmtCount} integer unit="orders" />
            </ChartCard>
            <ChartCard style={cardStyle} title="Revenue per month" subtitle="Last 12 months, cancelled orders left out">
              <ColumnChart data={view.monthlyRevenue} format={fmtMoney} />
            </ChartCard>
          </View>

          <Text style={styles.sectionTitle}>Merchants</Text>
          <View style={styles.wrapRow}>
            <ChartCard style={cardStyle} title="Orders by merchant, per month" subtitle="Last 6 months, top 5 merchants">
              {view.stack.length ? <StackedColumns months={view.stackMonths} series={view.stack} /> : <Text style={styles.empty}>No merchant orders yet.</Text>}
            </ChartCard>
            <ChartCard style={cardStyle} title="Merchant leaderboard" subtitle={`Revenue, ${range.label}`}>
              <RankedBars
                rows={data.merchants.map((m) => ({
                  label: m.name,
                  value: m.revenue,
                  note: `${plural(m.orders, "order")} · ${plural(m.items, "item")}${m.cancelled ? ` · ${m.cancelled} cancelled` : ""}`,
                }))}
                format={fmtMoney}
              />
            </ChartCard>
          </View>

          <Text style={styles.sectionTitle}>Orders and products</Text>
          <View style={styles.wrapRow}>
            <ChartCard style={cardStyle} title="Order status" subtitle={`${range.label}, where every order stands now`}>
              <SegmentedBar segments={view.segments} />
            </ChartCard>
            <ChartCard style={cardStyle} title="Top products" subtitle={`By revenue, ${range.label}`}>
              <RankedBars rows={data.topProducts.map((t) => ({ label: t.name, value: t.revenue, note: `${t.units} sold` }))} format={fmtMoney} />
            </ChartCard>
            <ChartCard style={cardStyle} title="Sales by category" subtitle={`By revenue, ${range.label}`}>
              <RankedBars rows={data.categories.map((c) => ({ label: c.category, value: c.revenue, note: `${c.units} sold` }))} format={fmtMoney} />
            </ChartCard>
          </View>

          <Text style={styles.footnote}>Revenue counts items that were not cancelled. Press and drag on a chart to read exact values.</Text>
        </View>
      </ScrollView>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.column}>
        <View style={[styles.topRow, { paddingHorizontal: hPad }]}>
          <Pressable style={styles.greeting} onPress={() => router.navigate("/profile")}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{firstName.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={styles.greetingText} numberOfLines={1}>
              Hey, {firstName}
            </Text>
          </Pressable>
          <Pressable style={[styles.refresh, styles.pointer]} onPress={() => load(days, true)} accessibilityLabel="Refresh analytics">
            <Ionicons name="refresh" size={20} color="#18181B" />
          </Pressable>
        </View>

        <View style={[styles.titleRow, { paddingHorizontal: hPad }]}>
          <Text style={styles.title}>Analytics</Text>
          {data ? (
            <Text style={styles.range}>
              {data.days >= 365 ? `${dayYear(data.from)} – ${dayYear(data.to)}` : `${dayShort(data.from)} – ${dayShort(data.to)}`}
            </Text>
          ) : null}
        </View>

        <ScrollRow contentContainerStyle={[styles.chips, { paddingHorizontal: hPad }]}>
          {RANGES.map((r) => {
            const active = r.days === days;
            return (
              <Pressable key={r.days} onPress={() => setDays(r.days)} style={[styles.chip, styles.pointer, active && styles.chipActive]}>
                {active ? <Ionicons name="sparkles" size={14} color={Brand.accent} /> : null}
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </ScrollRow>
      </View>

      <View style={[styles.column, styles.flex]}>{renderBody()}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9F9F9" },
  flex: { flex: 1 },
  pointer: { cursor: "pointer" },
  column: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" },

  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8, gap: 10 },
  greeting: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 24, borderWidth: 1, borderColor: Brand.border, paddingVertical: 6, paddingLeft: 6, paddingRight: 14, maxWidth: 220 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: Brand.accent, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: Brand.onAccent },
  greetingText: { fontSize: 15, fontWeight: "700", color: "#18181B", flexShrink: 1 },
  refresh: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: Brand.border, alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },

  titleRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 14 },
  title: { fontSize: 26, fontWeight: "800", color: "#18181B" },
  range: { fontSize: 13, color: "#71717A", fontWeight: "600" },

  chips: { gap: 10, paddingVertical: 14 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, backgroundColor: "#fff", borderWidth: 1, borderColor: Brand.border },
  chipActive: { backgroundColor: Brand.primary, borderColor: Brand.primary },
  chipText: { fontSize: 14, fontWeight: "600", color: "#3F3F46" },
  chipTextActive: { color: "#fff" },

  body: { paddingBottom: 28 },
  stack: { gap: GAP },
  dim: { opacity: 0.5 },
  wrapRow: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: "#18181B", marginTop: 8 },
  footnote: { fontSize: 12, color: "#71717A", marginTop: 4 },

  center: { marginTop: 40, alignItems: "center", gap: 12, padding: 24 },
  error: { color: Brand.error, fontSize: 14, textAlign: "center" },
  empty: { fontSize: 13, color: "#71717A", paddingVertical: 12 },
});
