import { Redirect } from "expo-router";

import { useAuth } from "@/context/AuthContext";

export default function Index() {
  const { token, isMerchant, isAdmin } = useAuth();
  return <Redirect href={token ? (isAdmin ? "/admin-analytics" : isMerchant ? "/merchant" : "/home") : "/login"} />;
}
