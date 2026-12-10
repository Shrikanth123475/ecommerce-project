import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { PrimaryButton } from "@/components/PrimaryButton";
import { TextField } from "@/components/TextField";
import { Brand } from "@/constants/theme";
import { useAddresses } from "@/context/AddressContext";
import { useAuth } from "@/context/AuthContext";
import { createAddress, updateAddress, type AddressLabel } from "@/services/addressService";
import { getErrorMessage } from "@/services/api";
import { PAGE_MAX_WIDTH } from "@/hooks/use-responsive";

const LABELS: AddressLabel[] = ["Home", "Work", "Other"];

type Errors = Partial<Record<"fullName" | "phone" | "line" | "city" | "pincode", string>>;

// Add a new delivery address, or edit one (?id=). With ?select=1 (opened from the cart) the new address
// is chosen for the order and you go straight back to the cart.
export default function AddressForm() {
  const router = useRouter();
  const { user } = useAuth();
  const { addresses, select, refresh } = useAddresses();
  const { id, select: selectMode } = useLocalSearchParams<{ id?: string; select?: string }>();
  const editing = id ? addresses.find((a) => a.id === Number(id)) : undefined;
  const first = addresses.length === 0;

  const [label, setLabel] = useState<AddressLabel>(editing?.label ?? "Home");
  const [fullName, setFullName] = useState(editing?.fullName ?? user?.name ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? user?.phone ?? "");
  const [line, setLine] = useState(editing?.line ?? "");
  const [city, setCity] = useState(editing?.city ?? "");
  const [pincode, setPincode] = useState(editing?.pincode ?? "");
  const [isDefault, setIsDefault] = useState(editing?.isDefault ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const validate = () => {
    const next: Errors = {};
    if (!fullName.trim()) next.fullName = "Enter the receiver's name";
    if (phone.trim() && !/^[6-9]\d{9}$/.test(phone.trim())) next.phone = "Enter a valid 10-digit mobile number";
    if (!line.trim()) next.line = "Enter the house number, building and street";
    if (!city.trim()) next.city = "Enter the city";
    if (!/^\d{6}$/.test(pincode.trim())) next.pincode = "Enter a valid 6-digit PIN code";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFormError(null);
    try {
      const input = { label, fullName: fullName.trim(), phone: phone.trim(), line: line.trim(), city: city.trim(), pincode: pincode.trim(), isDefault };
      const saved = editing ? await updateAddress(editing.id, input) : await createAddress(input);
      await refresh();
      if (selectMode === "1") {
        select(saved.id); // ship this order to the address just saved
        router.navigate("/cart");
      } else {
        router.back();
      }
    } catch (e) {
      setFormError(getErrorMessage(e, "Couldn't save this address. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: editing ? "Edit address" : "Add a new address" }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.section}>Contact details</Text>
          <TextField label="Receiver's name" value={fullName} onChangeText={setFullName} autoCapitalize="words" error={errors.fullName} />
          <TextField label="Mobile number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile number" error={errors.phone} />
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>Address</Text>
          <TextField label="House no., building, street, area" value={line} onChangeText={setLine} autoCapitalize="sentences" multiline error={errors.line} />
          <TextField label="City" value={city} onChangeText={setCity} autoCapitalize="words" error={errors.city} />
          <TextField label="PIN code" value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={6} error={errors.pincode} />

          <Text style={styles.label}>Save as</Text>
          <View style={styles.chips}>
            {LABELS.map((option) => (
              <Pressable key={option} onPress={() => setLabel(option)} style={[styles.chip, label === option && styles.chipActive]}>
                <Text style={[styles.chipText, label === option && styles.chipTextActive]}>{option}</Text>
              </Pressable>
            ))}
          </View>

          {first || editing?.isDefault ? null : (
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>Make this my default address</Text>
              <Switch value={isDefault} onValueChange={setIsDefault} trackColor={{ true: Brand.accent }} thumbColor="#fff" />
            </View>
          )}
        </View>

        {formError ? <Text style={styles.formError}>{formError}</Text> : null}
        <View style={styles.buttons}>
          <Pressable onPress={() => router.back()} disabled={saving} style={styles.cancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <View style={styles.saveWrap}>
            <PrimaryButton title={editing ? "Save changes" : "Save address"} onPress={save} loading={saving} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#F1F3F6" },
  content: { maxWidth: PAGE_MAX_WIDTH, width: "100%", alignSelf: "center", padding: 12, gap: 10, paddingBottom: 40 },
  card: { backgroundColor: "#fff", borderRadius: 8, padding: 14 },
  section: { fontSize: 15, fontWeight: "700", color: "#212121", marginBottom: 14 },
  label: { fontSize: 13, color: "#60646C", marginBottom: 6, fontWeight: "600" },
  chips: { flexDirection: "row", gap: 10, marginBottom: 8 },
  chip: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: Brand.border, backgroundColor: "#fff" },
  chipActive: { backgroundColor: "#ECFCCB", borderColor: Brand.primary },
  chipText: { fontSize: 14, color: "#212121" },
  chipTextActive: { color: Brand.primary, fontWeight: "700" },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12 },
  switchText: { fontSize: 14, color: "#212121", flex: 1 },
  formError: { color: Brand.error, fontSize: 14 },
  buttons: { flexDirection: "row", alignItems: "center", gap: 12 },
  cancel: { flex: 1, minHeight: 50, alignItems: "center", justifyContent: "center", borderRadius: 4, borderWidth: 1, borderColor: Brand.border, backgroundColor: "#fff" },
  cancelText: { color: "#212121", fontSize: 16, fontWeight: "600" },
  saveWrap: { flex: 1.4 },
});
