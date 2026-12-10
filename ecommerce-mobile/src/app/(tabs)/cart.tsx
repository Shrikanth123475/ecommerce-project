import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ItemThumb } from "@/components/ItemThumb";
import { PrimaryButton } from "@/components/PrimaryButton";
import { QuantityStepper } from "@/components/QuantityStepper";
import { Brand } from "@/constants/theme";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage, isStockError } from "@/services/api";
import {
  cartCount,
  cartTotal,
  decrementItem,
  getCart,
  incrementItem,
  removeItem,
  type Cart,
  type CartItem,
} from "@/services/cartService";
import { useAddresses } from "@/context/AddressContext";
import { useCart } from "@/context/CartContext";
import { placeOrder } from "@/services/orderService";
import { showAlert, showSuccess } from "@/utils/confirm";
import { formatPrice } from "@/utils/format";
import { useResponsive } from "@/hooks/use-responsive";

export default function CartScreen() {
  const router = useRouter();
  const { selected: address, refresh: refreshAddresses } = useAddresses();
  const toast = useToast();
  const { setCount: setCartBadge } = useCart();
  const [cart, setCart] = useState<Cart | null>(null);

  // Keep the badge in sync with whatever this screen is showing (add, remove, +/-, order placed).
  useEffect(() => {
    if (cart) setCartBadge(cartCount(cart.items));
  }, [cart, setCartBadge]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [placing, setPlacing] = useState(false);
  const hasLoaded = useRef(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!hasLoaded.current) setLoading(true);
    try {
      setCart(await getCart());
      setError(null);
      hasLoaded.current = true;
    } catch (e) {
      setError(getErrorMessage(e, "Couldn't load your cart."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      refreshAddresses(); // picks up anything added or changed on the addresses screen
    }, [load, refreshAddresses]),
  );

  const change = async (item: CartItem, action: (id: number) => Promise<void>, removes = false) => {
    setBusyId(item.cartItemId);
    setError(null);
    try {
      await action(item.cartItemId);
      setCart(await getCart());
    } catch (e) {
      if (isStockError(e)) {
        showAlert("Limited stock", getErrorMessage(e));
        setCart(await getCart().catch(() => cart)); // refresh so the stock shown is current
      } else {
        toast.show(getErrorMessage(e, "Couldn't update your cart."), "error");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePlaceOrder = async () => {
    // An order needs somewhere to go: ask for an address first.
    if (!address) {
      toast.show("Add a delivery address to place your order.", "info");
      router.push({ pathname: "/address-form", params: { select: "1" } });
      return;
    }
    // Always confirm where this order is going before it is placed.
    const where = `${address.fullName}${address.phone ? ` · +91 ${address.phone}` : ""}\n${address.line}, ${address.city} - ${address.pincode}`;
    const deliverHere = await showSuccess("Deliver to this address?", where, "Deliver here", "Change address");
    if (!deliverHere) {
      router.push({ pathname: "/addresses", params: { select: "1" } });
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      const order = await placeOrder(address.id);
      setCart((current) => (current ? { ...current, items: [] } : current));
      setPlacing(false);
      const keepShopping = await showSuccess(
        "Thank you for purchasing!",
        `Your order #${order.orderNumber} of ${formatPrice(order.totalAmount)} has been placed successfully. You can track it anytime in My Orders.`,
        "Continue shopping",
        "View order",
      );
      if (keepShopping) {
        router.navigate("/home");
      } else {
        router.push({ pathname: "/order/[id]", params: { id: String(order.orderId), placed: "1" } });
      }
    } catch (e) {
      if (isStockError(e)) {
        showAlert("Can't place order", getErrorMessage(e));
        setCart(await getCart().catch(() => cart));
      } else {
        toast.show(getErrorMessage(e, "Couldn't place your order."), "error");
      }
    } finally {
      setPlacing(false);
    }
  };

  const items = cart?.items ?? [];
  const { isDesktop } = useResponsive();

  if (loading) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ActivityIndicator style={styles.center} size="large" color={Brand.primary} />
      </SafeAreaView>
    );
  }

  if (!cart) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
          <View style={styles.retry}>
            <PrimaryButton title="Retry" onPress={() => load()} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const summaryCard = (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Price details</Text>
      <View style={styles.priceRow}>
        <Text style={styles.priceLabel}>Price ({cartCount(items)} items)</Text>
        <Text style={styles.priceValue}>{formatPrice(cartTotal(items))}</Text>
      </View>
      <View style={styles.priceRow}>
        <Text style={styles.priceLabel}>Delivery</Text>
        <Text style={[styles.priceValue, { color: "#388E3C" }]}>Free</Text>
      </View>
      <View style={[styles.priceRow, styles.totalRow]}>
        <Text style={styles.totalLabel}>Total amount</Text>
        <Text style={styles.totalValue}>{formatPrice(cartTotal(items))}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={[styles.header, isDesktop && { paddingHorizontal: 32 }]}>
        <Text style={styles.title}>My Cart{items.length ? ` (${cartCount(items)})` : ""}</Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.mobileCol}>
        <View style={styles.listCol}>
          <FlatList
            data={items}
            keyExtractor={(item) => String(item.cartItemId)}
            contentContainerStyle={items.length ? styles.list : styles.emptyList}
            refreshing={refreshing}
            onRefresh={() => load(true)}
            ListHeaderComponent={
              items.length ? (
                <View style={styles.address}>
                  <View style={styles.addressHead}>
                    <Text style={styles.addressLabel}>Deliver to</Text>
                    <Pressable
                      onPress={() => router.push({ pathname: address ? "/addresses" : "/address-form", params: { select: "1" } })}
                      hitSlop={8}
                    >
                      <Text style={styles.addressChange}>{address ? "CHANGE" : "ADD ADDRESS"}</Text>
                    </Pressable>
                  </View>
                  {address ? (
                    <>
                      <Text style={styles.addressName}>
                        {address.fullName} <Text style={styles.addressTag}>{address.label}</Text>
                      </Text>
                      <Text style={styles.addressText}>
                        {address.line}, {address.city} - {address.pincode}
                      </Text>
                      {address.phone ? <Text style={styles.addressText}>+91 {address.phone}</Text> : null}
                    </>
                  ) : (
                    <Text style={styles.addressText}>No delivery address yet. Add one to place your order.</Text>
                  )}
                </View>
              ) : undefined
            }
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Pressable
                  style={styles.row}
                  onPress={() =>
                    router.push({
                      pathname: "/product/[id]",
                      params: { id: String(item.productId) },
                    })
                  }
                >
                  <ItemThumb uri={item.imageUrl} />
                  <View style={styles.info}>
                    <Text style={styles.name} numberOfLines={2}>
                      {item.productName}
                    </Text>
                    {item.size ? <Text style={styles.sizeLine}>Size: {item.size}</Text> : null}
                  <Text style={styles.price}>{formatPrice(item.price)}</Text>
                    {item.stock <= 0 ? (
                      <Text style={[styles.stock, { color: Brand.error }]}>Out of stock</Text>
                    ) : item.quantity >= item.stock ? (
                      <Text style={[styles.stock, { color: Brand.warning }]}>
                        Only {item.stock} in stock – max reached
                      </Text>
                    ) : item.stock <= 5 ? (
                      <Text style={[styles.stock, { color: Brand.warning }]}>Only {item.stock} left</Text>
                    ) : null}
                  </View>
                </Pressable>
                <View style={styles.actions}>
                  <QuantityStepper
                    quantity={item.quantity}
                    disabled={busyId === item.cartItemId}
                    onIncrement={() =>
                      item.quantity >= item.stock
                        ? showAlert(
                            item.stock <= 0 ? "Out of stock" : "Limited stock",
                            item.stock <= 0
                              ? `${item.productName} is out of stock right now.`
                              : `Only ${item.stock} unit(s) of ${item.productName} available. You already have ${item.quantity} in your cart.`,
                          )
                        : change(item, incrementItem)
                    }
                    onDecrement={() => change(item, decrementItem, item.quantity === 1)}
                  />
                  <Pressable
                    onPress={() => change(item, removeItem, true)}
                    disabled={busyId === item.cartItemId}
                    hitSlop={8}
                  >
                    <Text style={styles.remove}>REMOVE</Text>
                  </Pressable>
                </View>
              </View>
            )}
            ListFooterComponent={items.length ? summaryCard : undefined}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>Your cart is empty</Text>
                <Text style={styles.message}>Add items to it now.</Text>
                <View style={styles.retry}>
                  <PrimaryButton title="Shop now" onPress={() => router.navigate("/home")} />
                </View>
              </View>
            }
          />
        </View>
      </View>

      {items.length ? (
        <View style={styles.footer}>
          <View>
            <Text style={styles.footerTotal}>{formatPrice(cartTotal(items))}</Text>
            <Text style={styles.footerHint}>Total</Text>
          </View>
          <View style={styles.footerButton}>
            <PrimaryButton title="Place Order" onPress={handlePlaceOrder} loading={placing} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F1F3F6" },
  header: {
    backgroundColor: Brand.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  title: { color: "#fff", fontSize: 18, fontWeight: "700" },
  error: {
    backgroundColor: "#FDECEA",
    color: Brand.error,
    padding: 12,
    fontSize: 14,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  message: { color: "#60646C", fontSize: 15, textAlign: "center" },
  retry: { marginTop: 16, alignSelf: "stretch" },
  list: { padding: 12, gap: 10 },
  mobileCol: { flex: 1 },
  listCol: { flex: 1, alignSelf: "stretch" },
  emptyList: { flexGrow: 1 },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 6,
  },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: "#212121" },
  address: { backgroundColor: "#fff", borderRadius: 8, padding: 12 },
  addressHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  addressLabel: { fontSize: 12, color: "#878787" },
  addressChange: { fontSize: 13, fontWeight: "800", color: Brand.primary },
  addressName: { fontSize: 14, fontWeight: "700", color: "#212121" },
  addressTag: { fontSize: 11, fontWeight: "700", color: "#60646C" },
  addressText: { fontSize: 14, color: "#212121", lineHeight: 20 },
  card: { backgroundColor: "#fff", borderRadius: 8, padding: 12, gap: 12 },
  row: { flexDirection: "row", gap: 12 },
  info: { flex: 1, gap: 6 },
  name: { fontSize: 15, color: "#212121" },
  price: { fontSize: 17, fontWeight: "700", color: "#212121" },
  stock: { fontSize: 12, fontWeight: "600" },
  sizeLine: { fontSize: 13, color: "#60646C" },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  remove: { color: "#60646C", fontSize: 13, fontWeight: "700" },
  sectionTitle: { fontSize: 14, color: "#878787", fontWeight: "700" },
  priceRow: { flexDirection: "row", justifyContent: "space-between" },
  priceLabel: { fontSize: 14, color: "#212121" },
  priceValue: { fontSize: 14, color: "#212121" },
  totalRow: { borderTopWidth: 1, borderTopColor: "#EEF0F4", paddingTop: 12 },
  totalLabel: { fontSize: 16, fontWeight: "700", color: "#212121" },
  totalValue: { fontSize: 16, fontWeight: "700", color: "#212121" },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#EEF0F4",
  },
  footerTotal: { fontSize: 18, fontWeight: "800", color: "#212121" },
  footerHint: { fontSize: 12, color: "#878787" },
  footerButton: { width: 180 },
});
