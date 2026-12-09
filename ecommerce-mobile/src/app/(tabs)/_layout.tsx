import { Redirect, usePathname } from "expo-router";

import AppTabs from "@/components/app-tabs";
import { useAuth } from "@/context/AuthContext";

const CUSTOMER_ONLY = ["/home", "/cart", "/orders", "/wishlist"];

export default function TabsLayout() {
  const { isMerchant } = useAuth();
  const pathname = usePathname();

  // Sellers only use the Products and Account screens.
  if (isMerchant && CUSTOMER_ONLY.includes(pathname)) {
    return <Redirect href="/merchant" />;
  }
  return <AppTabs />;
}
