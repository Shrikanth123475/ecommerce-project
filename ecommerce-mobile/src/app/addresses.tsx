import { Ionicons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { PrimaryButton } from "@/components/PrimaryButton";
import { Brand } from "@/constants/theme";
import { useAddresses } from "@/context/AddressContext";
import { useToast } from "@/context/ToastContext";
import { deleteAddress, setDefaultAddress, type Address } from "@/services/addressService";
import { getErrorMessage } from "@/services/api";
import { PAGE_MAX_WIDTH } from "@/hooks/use-responsive";
import { confirmAction } from "@/utils/confirm";

const LABEL_ICON = { Home: "home-outline", Work: "briefcase-outline", Other: "location-outline" } as const;

// "My addresses" (from Profile) and "Deliver to" (from the cart, with ?select=1: tapping an address picks it).
export default function AddressesScreen() {
  const router = useRouter();
  const toast = useToast();
  const { select: selectMode } = useLocalSearchParams<{ select?: string }>();
  const picking = selectMode === "1";
  const { addresses, loaded, selected, select, refresh } = useAddresses();
  const [busyId, setBusyId] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const choose = (a: Address) => {
    select(a.id);
    router.back();
  };

  const makeDefault = async (a: Address) => {
    setBusyId(a.id);
    try {
      await setDefaultAddress(a.id);
      await refresh();
    } catch (e) {
      toast.show(getErrorMessage(e, "Couldn't change your default address."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (a: Address) => {
    const ok = await confirmAction("Remove this address?", `${a.line}, ${a.city} will be removed. Orders already placed to it are not affected.`, "Remove");
    if (!ok) return;
    setBusyId(a.id);
    try {
      await deleteAddress(a.id);
      await refresh();
    } catch (e) {
      toast.show(getErrorMessage(e, "Couldn't remove this address."), "error");
    } finally {
      setBusyId(null);
    }
  };

  const add = () => router.push({ pathname: "/address-form", params: picking ? { select: "1" } : {} });
  const edit = (a: Address) => router.push({ pathname: "/address-form", params: { id: String(a.id), ...(picking ? { select: "1" } : {}) } });

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: picking ? "Deliver to" : "My addresses" }} />
      {!loaded ? (
        <ActivityIndicator style={styles.center} size="large" color={Brand.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {addresses.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="location-outline" size={40} color="#A1A1AA" />
              <Text style={styles.emptyTitle}>No saved addresses</Text>
              <Text style={styles.muted}>Add an address and we&apos;ll deliver your orders there.</Text>
            </View>
          ) : null}

          {addresses.map((a) => {
            const isSelected = picking && selected?.id === a.id;
            return (
              <Pressable key={a.id} onPress={picking ? () => choose(a) : undefined} style={[styles.card, isSelected && styles.cardSelected]} accessibilityRole={picking ? "button" : undefined}>
                <View style={styles.head}>
                  {picking ? <Ionicons name={isSelected ? "radio-button-on" : "radio-button-off"} size={22} color={isSelected ? Brand.primary : "#A1A1AA"} /> : null}
                  <View style={styles.pill}>
                    <Ionicons name={LABEL_ICON[a.label] ?? "location-outline"} size={14} color="#3F3F46" />
                    <Text style={styles.pillText}>{a.label}</Text>
                  </View>
                  {a.isDefault ? (
                    <View style={styles.defaultPill}>
                      <Text style={styles.defaultText}>Default</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.name}>
                  {a.fullName} {a.phone ? <Text style={styles.phone}>· +91 {a.phone}</Text> : null}
                </Text>
                <Text style={styles.line}>{a.line}</Text>
                <Text style={styles.line}>
                  {a.city} - {a.pincode}
                </Text>

                <View style={styles.actions}>
                  <Pressable onPress={() => edit(a)} hitSlop={8} disabled={busyId === a.id}>
                    <Text style={styles.action}>EDIT</Text>
                  </Pressable>
                  <Pressable onPress={() => remove(a)} hitSlop={8} disabled={busyId === a.id}>
                    <Text style={[styles.action, { color: Brand.error }]}>REMOVE</Text>
                  </Pressable>
                  {!a.isDefault ? (
                    <Pressable onPress={() => makeDefault(a)} hitSlop={8} disabled={busyId === a.id}>
                      <Text style={styles.action}>MAKE DEFAULT</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.footer}>
        <PrimaryButton title="+ Add a new address" onPress={add} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F1F3F6" },
  center: { flex: 1 },
  content: { maxWidth: PAGE_MAX_WIDTH, width: "100%", alignSelf: "center", padding: 12, gap: 10, paddingBottom: 24 },
  empty: { alignItems: "center", gap: 6, padding: 32 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: "#212121" },
  muted: { fontSize: 14, color: "#60646C", textAlign: "center" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, gap: 4, borderWidth: 1.5, borderColor: "transparent" },
  cardSelected: { borderColor: Brand.primary },
  head: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: Brand.surface, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  pillText: { fontSize: 12, fontWeight: "700", color: "#3F3F46" },
  defaultPill: { backgroundColor: "#ECFCCB", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  defaultText: { fontSize: 12, fontWeight: "700", color: "#365314" },
  name: { fontSize: 15, fontWeight: "700", color: "#212121" },
  phone: { fontWeight: "500", color: "#60646C" },
  line: { fontSize: 14, color: "#3F3F46", lineHeight: 20 },
  actions: { flexDirection: "row", gap: 20, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#EEF0F4" },
  action: { fontSize: 13, fontWeight: "700", color: "#52525B" },
  footer: { padding: 12, backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: "#EEF0F4" },
});
