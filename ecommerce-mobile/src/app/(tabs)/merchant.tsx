import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { NotificationBell } from "@/components/NotificationBell";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScrollRow } from "@/components/ScrollRow";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import { deleteProduct, getMyProducts, type Product } from "@/services/productService";
import { confirmAction } from "@/utils/confirm";
import { formatPrice } from "@/utils/format";
import { discountPercent, galleryOf } from "@/utils/product";

const LOW_STOCK = 5;
const GAP = 14;
const MAX_WIDTH = 1440;

// Merchant home: same look as the customer Home (greeting, search, chips, banner, big photo cards),
// but every card manages the product instead of buying it.
export default function MerchantScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, isMerchant } = useAuth();
  const { contentWidth, columns, isDesktop } = useResponsive();
  const hPad = isDesktop ? 32 : 16;
  const cardWidth = (contentWidth - hPad * 2 - GAP * (columns - 1)) / columns;

  const [products, setProducts] = useState<Product[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // "" = all, "low" / "out" = stock filters, anything else = a category name
  const [filter, setFilter] = useState("");
  const hasLoaded = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!hasLoaded.current) setLoading(true);
    try {
      setProducts(await getMyProducts());
      setError(null);
      hasLoaded.current = true;
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load products."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload whenever the tab is focused, so a product saved in the form shows up when we come back.
  useFocusEffect(
    useCallback(() => {
      if (isMerchant) load();
    }, [isMerchant, load]),
  );

  const stats = useMemo(() => {
    const list = products ?? [];
    return {
      total: list.length,
      low: list.filter((p) => p.quantity > 0 && p.quantity <= LOW_STOCK).length,
      out: list.filter((p) => p.quantity <= 0).length,
    };
  }, [products]);

  const categories = useMemo(
    () => Array.from(new Set((products ?? []).map((p) => p.category).filter((c): c is string => Boolean(c)))).sort(),
    [products],
  );

  const chips = useMemo(
    () => [
      { value: "", label: "All" },
      { value: "low", label: `Low stock (${stats.low})` },
      { value: "out", label: `Out of stock (${stats.out})` },
      ...categories.map((c) => ({ value: c, label: c })),
    ],
    [categories, stats],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products ?? []).filter((p) => {
      if (filter === "low") {
        if (!(p.quantity > 0 && p.quantity <= LOW_STOCK)) return false;
      } else if (filter === "out") {
        if (p.quantity > 0) return false;
      } else if (filter && p.category !== filter) {
        return false;
      }
      return !q || `${p.name} ${p.brand ?? ""} ${p.category ?? ""}`.toLowerCase().includes(q);
    });
  }, [products, query, filter]);

  // Pad the last row so a lone card doesn't stretch across the whole width.
  const gridData = useMemo<(Product | null)[]>(() => {
    const filler = (columns - (visible.length % columns)) % columns;
    return [...visible, ...Array<null>(filler).fill(null)];
  }, [visible, columns]);

  const remove = async (product: Product) => {
    const ok = await confirmAction("Delete product?", `"${product.name}" will be removed from the store.`, "Delete", "Cancel");
    if (!ok) return;
    try {
      await deleteProduct(product.id);
      setProducts((prev) => prev?.filter((p) => p.id !== product.id) ?? prev);
      toast.show("Product deleted", "success");
    } catch (e) {
      toast.show(getErrorMessage(e, "Couldn't delete this product. It may be part of an existing order or cart."), "error");
    }
  };

  const edit = (product: Product) => router.push({ pathname: "/merchant-product", params: { id: String(product.id) } });
  const add = () => router.push("/merchant-product");

  // Customers can't reach this screen from the tab bar, but guard direct links too.
  if (!isMerchant) return <Redirect href="/home" />;

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Merchant";
  const initial = firstName.charAt(0).toUpperCase();
  const filtersActive = Boolean(filter) || Boolean(query.trim());
  const sectionTitle = filter === "low" ? "Low stock" : filter === "out" ? "Out of stock" : filter ? filter : filtersActive ? "Results" : "Your products";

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
        key={columns}
        data={gridData}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
        keyExtractor={(p, i) => (p ? String(p.id) : `filler-${i}`)}
        contentContainerStyle={[styles.list, { paddingHorizontal: hPad }]}
        refreshing={refreshing}
        onRefresh={() => load(true)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {filtersActive ? null : (
              <View style={[styles.banner, isDesktop && styles.bannerDesktop]}>
                <View style={styles.bannerText}>
                  <Text style={styles.bannerTitle}>Your store at a glance</Text>
                  <Text style={styles.bannerSub}>Keep prices and stock up to date so customers always see the right details.</Text>
                  <Pressable style={[styles.bannerButton, styles.pointer]} onPress={add}>
                    <Text style={styles.bannerButtonText}>+ Add product</Text>
                  </Pressable>
                </View>
                <View style={styles.bannerStats}>
                  <Stat label="Products" value={stats.total} />
                  <Stat label="Low stock" value={stats.low} color="#FB923C" />
                  <Stat label="Out of stock" value={stats.out} color="#F87171" />
                </View>
              </View>
            )}
            <View style={styles.titleRow}>
              <Text style={styles.sectionTitle}>{sectionTitle}</Text>
              {filtersActive ? (
                <Pressable
                  onPress={() => {
                    setFilter("");
                    setQuery("");
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.seeAll}>Clear</Text>
                </Pressable>
              ) : (
                <Text style={styles.seeAll}>{stats.total} items</Text>
              )}
            </View>
          </View>
        }
        renderItem={({ item }) =>
          item ? <ManageCard product={item} width={cardWidth} onEdit={edit} onDelete={remove} /> : <View style={{ width: cardWidth }} />
        }
        ListEmptyComponent={<Text style={styles.empty}>No products found.</Text>}
      />
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.column1}>
        <View style={[styles.topRow, { paddingHorizontal: hPad }]}>
          <Pressable style={styles.greeting} onPress={() => router.navigate("/profile")}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <Text style={styles.greetingText} numberOfLines={1}>
              Hey, {firstName}
            </Text>
          </Pressable>
          <View style={styles.headerButtons}>
            <NotificationBell />
            <Pressable style={[styles.addPill, styles.pointer]} onPress={add} accessibilityLabel="Add product">
              <Ionicons name="add" size={20} color={Brand.onAccent} />
              {isDesktop ? <Text style={styles.addPillText}>Add product</Text> : null}
            </Pressable>
          </View>
        </View>

        <View style={[styles.searchRow, { paddingHorizontal: hPad }]}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color="#71717A" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search your products"
              placeholderTextColor="#A1A1AA"
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
          </View>
        </View>

        <ScrollRow contentContainerStyle={[styles.chips, { paddingHorizontal: hPad }]}>
          {chips.map((chip) => {
            const active = chip.value === filter;
            return (
              <Pressable key={chip.value || "all"} onPress={() => setFilter(chip.value)} style={[styles.chip, styles.pointer, active && styles.chipActive]}>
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

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ManageCard({
  product,
  width,
  onEdit,
  onDelete,
}: {
  product: Product;
  width: number;
  onEdit: (p: Product) => void;
  onDelete: (p: Product) => void;
}) {
  const out = product.quantity <= 0;
  const low = !out && product.quantity <= LOW_STOCK;
  const off = discountPercent(product);
  const hero = galleryOf(product)[0];

  return (
    <View style={[styles.card, { width }]}>
      <Pressable onPress={() => onEdit(product)} style={[styles.imageBox, styles.pointer, { height: Math.round(width * 0.9) }]}>
        <Image source={hero ? { uri: hero } : undefined} style={styles.image} contentFit="cover" transition={150} />
        {off > 0 ? (
          <View style={styles.offBadge}>
            <Text style={styles.offBadgeText}>{off}% OFF</Text>
          </View>
        ) : null}
        {out || low ? (
          <View style={styles.stockBadge}>
            <Text style={[styles.stockBadgeText, { color: out ? Brand.error : Brand.warning }]}>{out ? "Out of stock" : `Only ${product.quantity} left`}</Text>
          </View>
        ) : null}
      </Pressable>

      <View style={styles.info}>
        <Text style={styles.meta} numberOfLines={1}>
          {[product.category, product.brand].filter(Boolean).join(" · ")}
        </Text>
        <Text style={styles.name} numberOfLines={1}>
          {product.name}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(product.price)}</Text>
          {off > 0 && product.mrp ? <Text style={styles.mrp}>{formatPrice(product.mrp)}</Text> : null}
        </View>
        <Text style={[styles.stock, out ? { color: Brand.error } : low ? { color: Brand.warning } : null]}>
          {out ? "Out of stock" : `${product.quantity} in stock`}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable style={[styles.edit, styles.pointer]} onPress={() => onEdit(product)}>
          <Ionicons name="create-outline" size={16} color={Brand.onAccent} />
          <Text style={styles.editText}>Edit</Text>
        </Pressable>
        <Pressable style={[styles.del, styles.pointer]} onPress={() => onDelete(product)} accessibilityLabel={`Delete ${product.name}`}>
          <Ionicons name="trash-outline" size={16} color={Brand.error} />
          <Text style={styles.delText}>Delete</Text>
        </Pressable>
      </View>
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
  addPill: { height: 46, minWidth: 46, borderRadius: 23, backgroundColor: Brand.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12 },
  addPillText: { fontSize: 14, fontWeight: "800", color: Brand.onAccent, paddingRight: 6 },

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
  bannerButton: { alignSelf: "flex-start", marginTop: 6, backgroundColor: "#FB923C", borderRadius: 22, paddingHorizontal: 20, paddingVertical: 11 },
  bannerButtonText: { fontSize: 14, fontWeight: "800", color: "#1F1B1B" },
  bannerStats: { flexDirection: "row", gap: 10 },
  stat: { flex: 1, minWidth: 90, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: "center" },
  statValue: { fontSize: 28, fontWeight: "800", color: Brand.accent },
  statLabel: { fontSize: 12, color: "#D4D4D8", marginTop: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#18181B" },
  seeAll: { fontSize: 13, color: "#71717A", fontWeight: "600" },

  gridRow: { gap: GAP },
  card: { backgroundColor: "#fff", marginBottom: 18 },
  imageBox: { borderRadius: 20, overflow: "hidden", backgroundColor: Brand.surface },
  image: { width: "100%", height: "100%", backgroundColor: Brand.surface },
  offBadge: { position: "absolute", left: 10, top: 10, backgroundColor: "#16A34A", borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  offBadgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  stockBadge: { position: "absolute", left: 10, bottom: 10, backgroundColor: "#fff", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  stockBadgeText: { fontSize: 11, fontWeight: "700" },
  info: { paddingTop: 10, gap: 2 },
  meta: { fontSize: 11, color: "#71717A" },
  name: { fontSize: 14, fontWeight: "600", color: "#18181B" },
  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, flexWrap: "wrap" },
  price: { fontSize: 15, fontWeight: "800", color: "#18181B" },
  mrp: { fontSize: 12, color: "#A1A1AA", textDecorationLine: "line-through" },
  stock: { fontSize: 12, color: "#388E3C", fontWeight: "600" },
  actions: { flexDirection: "row", gap: 8, marginTop: 10 },
  edit: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 20, backgroundColor: Brand.accent },
  editText: { fontSize: 13, fontWeight: "800", color: Brand.onAccent },
  del: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 20, borderWidth: 1, borderColor: Brand.error },
  delText: { fontSize: 13, fontWeight: "700", color: Brand.error },

  center: { marginTop: 40, alignItems: "center", gap: 12, padding: 24 },
  error: { color: Brand.error, fontSize: 14, textAlign: "center" },
  empty: { textAlign: "center", color: "#878787", marginTop: 30 },
});
