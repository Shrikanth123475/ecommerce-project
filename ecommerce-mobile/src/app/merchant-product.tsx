import { Image } from "expo-image";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { PrimaryButton } from "@/components/PrimaryButton";
import { TextField } from "@/components/TextField";
import { Brand } from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useResponsive } from "@/hooks/use-responsive";
import { getErrorMessage } from "@/services/api";
import { createProduct, getProduct, updateProduct, type Product } from "@/services/productService";

type Errors = Partial<Record<"name" | "price" | "mrp" | "quantity", string>>;

// Add (no id) or edit (?id=...) a product. Merchant only.
export default function MerchantProductScreen() {
  const router = useRouter();
  const toast = useToast();
  const { isMerchant } = useAuth();
  const { width, isDesktop } = useResponsive();
  const wide = width >= 700; // price, MRP and stock sit side by side from tablet up
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = Boolean(id);

  // The full product is kept so an edit sends back the fields this form doesn't show
  // (gallery, sizes, offers...). The backend's PUT would otherwise blank them.
  const [existing, setExisting] = useState<Product | null>(null);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [mrp, setMrp] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const p = await getProduct(id);
        setExisting(p);
        setName(p.name ?? "");
        setPrice(String(p.price ?? ""));
        setMrp(p.mrp != null ? String(p.mrp) : "");
        setQuantity(String(p.quantity ?? ""));
        setCategory(p.category ?? "");
        setBrand(p.brand ?? "");
        setImageUrl(p.imageUrl ?? "");
        setDescription(p.description ?? "");
      } catch (e) {
        setFormError(getErrorMessage(e, "Couldn't load this product."));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const validate = () => {
    const next: Errors = {};
    if (!name.trim()) next.name = "Enter a product name";
    const p = Number(price);
    if (!price.trim() || Number.isNaN(p) || p <= 0) next.price = "Enter a price greater than 0";
    if (mrp.trim() && (Number.isNaN(Number(mrp)) || Number(mrp) < p)) next.mrp = "MRP must be a number, not less than the price";
    const q = Number(quantity);
    if (!quantity.trim() || !Number.isInteger(q) || q < 0) next.quantity = "Enter stock as a whole number (0 or more)";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        ...(existing ?? {}),
        name: name.trim(),
        price: Number(price),
        mrp: mrp.trim() ? Number(mrp) : null,
        quantity: Number(quantity),
        category: category.trim() || null,
        brand: brand.trim() || null,
        imageUrl: imageUrl.trim() || null,
        description: description.trim() || null,
      };
      if (existing) await updateProduct(existing.id, payload);
      else await createProduct(payload);
      toast.show(existing ? "Product updated" : "Product added", "success");
      router.back();
    } catch (e) {
      setFormError(getErrorMessage(e, "Couldn't save the product. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  if (!isMerchant) return <Redirect href="/home" />;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: editing ? "Edit product" : "Add product" }} />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]} keyboardShouldPersistTaps="handled">
          <Text style={styles.pageTitle}>{editing ? "Edit product" : "Add a new product"}</Text>
          <Text style={styles.pageSub}>
            {editing ? "Update the details below. Changes show up for customers right away." : "Fill in the details and it will appear in the store for customers."}
          </Text>

          <View style={[styles.columns, isDesktop && styles.columnsDesktop]}>
            <View style={[styles.col, isDesktop && styles.colMain]}>
              <View style={styles.card}>
                <Text style={styles.section}>Basic details</Text>
                <TextField label="Product name" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
                <View style={[styles.row, wide && styles.rowWide]}>
                  <View style={styles.cell}>
                    <TextField label="Brand" value={brand} onChangeText={setBrand} autoCapitalize="words" />
                  </View>
                  <View style={styles.cell}>
                    <TextField label="Category" value={category} onChangeText={setCategory} autoCapitalize="words" />
                  </View>
                </View>
                <TextField label="Description" value={description} onChangeText={setDescription} autoCapitalize="sentences" multiline />
              </View>

              <View style={styles.card}>
                <Text style={styles.section}>Price and stock</Text>
                <View style={[styles.row, wide && styles.rowWide]}>
                  <View style={styles.cell}>
                    <TextField label="Selling price (₹)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" error={errors.price} />
                  </View>
                  <View style={styles.cell}>
                    <TextField
                      label="MRP (₹, optional)"
                      value={mrp}
                      onChangeText={setMrp}
                      keyboardType="decimal-pad"
                      placeholder="Before discount"
                      error={errors.mrp}
                    />
                  </View>
                  <View style={styles.cell}>
                    <TextField label="Stock quantity" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" error={errors.quantity} />
                  </View>
                </View>
              </View>
            </View>

            <View style={[styles.col, isDesktop && styles.colSide]}>
              <View style={styles.card}>
                <Text style={styles.section}>Image</Text>
                <View style={styles.preview}>
                  {imageUrl.trim() ? (
                    <Image source={{ uri: imageUrl.trim() }} style={styles.previewImage} contentFit="cover" transition={150} />
                  ) : (
                    <Text style={styles.previewEmpty}>🛍️{"\n"}Photo preview</Text>
                  )}
                </View>
                <TextField
                  label="Image URL"
                  value={imageUrl}
                  onChangeText={setImageUrl}
                  autoCapitalize="none"
                  keyboardType="url"
                  placeholder="https://..."
                />
              </View>

              {formError ? <Text style={styles.formError}>{formError}</Text> : null}
              <View style={styles.buttons}>
                <Pressable onPress={() => router.back()} disabled={saving} style={styles.cancel}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <View style={styles.saveWrap}>
                  <PrimaryButton title={editing ? "Save changes" : "Add product"} onPress={save} loading={saving} />
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#fff" },
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 16, paddingBottom: 48 },
  contentDesktop: { maxWidth: 1240, padding: 32 },
  pageTitle: { fontSize: 26, fontWeight: "800", color: "#18181B" },
  pageSub: { fontSize: 14, color: "#71717A", marginTop: 4, marginBottom: 18 },
  columns: { gap: 14 },
  columnsDesktop: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  col: { gap: 14 },
  colMain: { flex: 1.7 },
  colSide: { flex: 1 },
  card: { backgroundColor: Brand.surface, borderRadius: 20, padding: 18 },
  section: { fontSize: 16, fontWeight: "800", color: "#18181B", marginBottom: 14 },
  row: { flexDirection: "column" },
  rowWide: { flexDirection: "row", gap: 12 },
  cell: { flex: 1 },
  preview: {
    width: "100%",
    aspectRatio: 1.2,
    maxHeight: 320,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  previewImage: { width: "100%", height: "100%" },
  previewEmpty: { textAlign: "center", color: "#A1A1AA", fontSize: 14, lineHeight: 26 },
  formError: { color: Brand.error, fontSize: 14 },
  buttons: { flexDirection: "row", alignItems: "center", gap: 12 },
  cancel: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: Brand.border,
    backgroundColor: "#fff",
  },
  cancelText: { color: "#212121", fontSize: 16, fontWeight: "700" },
  saveWrap: { flex: 1.4 },
});
