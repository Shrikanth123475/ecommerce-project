import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { useAuth } from "@/context/AuthContext";
import { getAddresses, type Address } from "@/services/addressService";

type AddressValue = {
  addresses: Address[];
  loaded: boolean;
  /** The address orders will be delivered to: the one picked at checkout, else the default, else the first. */
  selected: Address | null;
  select: (id: number) => void;
  refresh: () => Promise<void>;
};

const AddressContext = createContext<AddressValue | null>(null);

// Keeps the customer's saved addresses and which one is chosen for the order being placed.
export function AddressProvider({ children }: { children: ReactNode }) {
  const { token, user } = useAuth();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Sellers and admins have no delivery addresses.
  const isCustomer = Boolean(token) && user?.role !== "MERCHANT" && user?.role !== "ADMIN";

  const refresh = useCallback(async () => {
    if (!isCustomer) {
      setAddresses([]);
      setSelectedId(null);
      return;
    }
    try {
      setAddresses(await getAddresses());
      setLoaded(true);
    } catch {
      // Keep what we had if the request fails.
    }
  }, [isCustomer]);

  // Load when someone signs in; clear when they sign out or aren't a customer.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const list = isCustomer ? await getAddresses().catch(() => null) : [];
      if (cancelled || list === null) return;
      setAddresses(list);
      setLoaded(isCustomer);
      if (!isCustomer) setSelectedId(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [isCustomer]);

  const selected = useMemo(
    () => addresses.find((a) => a.id === selectedId) ?? addresses.find((a) => a.isDefault) ?? addresses[0] ?? null,
    [addresses, selectedId],
  );

  const value = useMemo(() => ({ addresses, loaded, selected, select: setSelectedId, refresh }), [addresses, loaded, selected, refresh]);
  return <AddressContext.Provider value={value}>{children}</AddressContext.Provider>;
}

export function useAddresses() {
  const ctx = useContext(AddressContext);
  if (!ctx) throw new Error("useAddresses must be used inside AddressProvider");
  return ctx;
}
