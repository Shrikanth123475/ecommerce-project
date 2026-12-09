import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AuthLayout } from "@/components/AuthLayout";
import { PrimaryButton } from "@/components/PrimaryButton";
import { TextField } from "@/components/TextField";
import { Brand } from "@/constants/theme";
import { SellerNotApprovedError, WrongLoginError, useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/services/api";

// Separate entry point for sellers. Customers who try it are turned away; merchants land on the Store tab.
export default function MerchantLoginScreen() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    const nextErrors: typeof errors = {};
    if (!email.trim()) nextErrors.email = "Enter your merchant email";
    if (!password) nextErrors.password = "Enter your password";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await signIn(email, password, "MERCHANT");
    } catch (error) {
      const form = error instanceof WrongLoginError || error instanceof SellerNotApprovedError ? error.message : getErrorMessage(error, "Login failed. Please try again.");
      setErrors({ form });
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Merchant login" subtitle="Manage your products, prices and stock">
      <TextField
        label="Merchant email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={errors.email}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="off"
        textContentType="none"
        error={errors.password}
        onSubmitEditing={handleLogin}
      />
      {errors.form ? <Text style={styles.formError}>{errors.form}</Text> : null}
      <PrimaryButton title="Sign in to your store" onPress={handleLogin} loading={submitting} tone="dark" />
      <View style={styles.footer}>
        <Text style={styles.footerText}>Shopping instead? </Text>
        <Link href="/login" style={styles.link}>
          Customer login
        </Link>
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>New seller? </Text>
        <Link href="/seller-register" style={styles.link}>
          Apply to sell
        </Link>
      </View>
      <View style={styles.footer}>
        <Text style={styles.footerText}>ShopEase staff? </Text>
        <Link href="/admin-login" style={styles.link}>
          Admin login
        </Link>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  formError: { color: Brand.error, marginBottom: 12, fontSize: 14 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 14 },
  footerText: { color: "#60646C", fontSize: 14 },
  link: { color: Brand.primary, fontWeight: "700", fontSize: 14 },
});
