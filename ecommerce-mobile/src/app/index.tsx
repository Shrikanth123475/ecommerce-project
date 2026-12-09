import { Redirect } from "expo-router";

import { useAuth } from "@/context/AuthContext";

export default function Index() {
  const { token, isMerchant } = useAuth();
  return <Redirect href={token ? (isMerchant ? "/merchant" : "/home") : "/login"} />;
}
