import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AuthLayout } from "@/components/AuthLayout";
import { PrimaryButton } from "@/components/PrimaryButton";
import { TextField } from "@/components/TextField";
import { Brand } from "@/constants/theme";
import { getErrorMessage } from "@/services/api";
import { registerSeller } from "@/services/authService";

type Errors = { storeName?: string; name?: string; email?: string; phone?: string; password?: string; form?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Seller application. The account is created as PENDING and works only after an admin approves it.
export default function SellerRegisterScreen() {
  const router = useRouter();
  const [storeName, setStoreName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    const nextErrors: Errors = {};
    if (!storeName.trim()) nextErrors.storeName = "Enter your store name";
    if (!name.trim()) nextErrors.name = "Enter your name";
    if (!EMAIL_PATTERN.test(email.trim())) nextErrors.email = "Enter a valid email";
    if (phone.trim() && !/^[6-9]\d{9}$/.test(phone.trim())) nextErrors.phone = "Enter a valid 10-digit mobile number";
    if (password.length < 6) nextErrors.password = "Password must be at least 6 characters";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await registerSeller({
        storeName: storeName.trim(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
        password,
      });
      setSubmitted(true);
    } catch (error) {
      setErrors({ form: getErrorMessage(error, "Couldn't submit your application. Please try again.") });
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <AuthLayout compact title="Application submitted" subtitle="Thanks for applying to sell on ShopEase">
        <View style={styles.done}>
          <Text style={styles.doneIcon}>✅</Text>
          <Text style={styles.doneText}>
            Your seller account for <Text style={styles.bold}>{storeName.trim()}</Text> is waiting for admin approval. You can sign in as a
            merchant as soon as it is approved.
          </Text>
        </View>
        <PrimaryButton title="Go to merchant login" onPress={() => router.replace("/merchant-login")} tone="dark" />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout compact title="Become a seller" subtitle="Apply to sell on ShopEase. An admin reviews every application.">
      <TextField label="Store name" value={storeName} onChangeText={setStoreName} autoCapitalize="words" error={errors.storeName} />
      <TextField label="Your name" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email}
      />
      <TextField
        label="Mobile number (optional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        maxLength={10}
        error={errors.phone}
      />
      <TextField label="City (optional)" value={city} onChangeText={setCity} autoCapitalize="words" />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        error={errors.password}
        onSubmitEditing={handleSubmit}
      />
      {errors.form ? <Text style={styles.formError}>{errors.form}</Text> : null}
      <PrimaryButton title="Submit application" onPress={handleSubmit} loading={submitting} tone="dark" />
      <View style={styles.footer}>
        <Text style={styles.footerText}>Already approved? </Text>
        <Link href="/merchant-login" style={styles.link}>
          Merchant login
        </Link>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  formError: { color: Brand.error, marginBottom: 12, fontSize: 14 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 24 },
  footerText: { color: "#60646C", fontSize: 14 },
  link: { color: Brand.primary, fontWeight: "700", fontSize: 14 },
  done: { backgroundColor: "#fff", borderRadius: 16, padding: 18, marginBottom: 16, alignItems: "center", gap: 10 },
  doneIcon: { fontSize: 36 },
  doneText: { fontSize: 14, color: "#3F3F46", textAlign: "center", lineHeight: 21 },
  bold: { fontWeight: "800", color: "#18181B" },
});
