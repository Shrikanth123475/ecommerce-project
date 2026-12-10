import { Redirect, usePathname } from "expo-router";

import AppTabs from "@/components/app-tabs";
import { useAuth } from "@/context/AuthContext";

const CUSTOMER_ONLY = ["/home", "/cart", "/orders", "/wishlist"];
const MERCHANT_ONLY = ["/merchant", "/merchant-orders"];

export default function TabsLayout() {
  const { isMerchant, isAdmin } = useAuth();
  const pathname = usePathname();

  // Each kind of account only uses its own screens (and Account), even if it types another URL.
  if (isAdmin && [...CUSTOMER_ONLY, ...MERCHANT_ONLY].includes(pathname)) {
    return <Redirect href="/admin-analytics" />;
  }
  if (isMerchant && [...CUSTOMER_ONLY, "/admin", "/admin-activity", "/admin-analytics"].includes(pathname)) {
    return <Redirect href="/merchant" />;
  }
  return <AppTabs />;
}
