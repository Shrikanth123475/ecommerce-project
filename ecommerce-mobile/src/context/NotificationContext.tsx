import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import { getUnreadCount } from "@/services/notificationService";

import { useAuth } from "./AuthContext";

type NotificationContextValue = {
  /** How many messages the signed-in user has not read yet. */
  unread: number;
  refresh: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POLL_MS = 30000;

// Keeps the bell badge fresh: checks when the user signs in, every 30 seconds, and when the app comes back.
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { token } = useAuth();
  const [count, setCount] = useState(0);
  // Signed out means nothing unread, whatever the last count was.
  const unread = token ? count : 0;

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      setCount(await getUnreadCount());
    } catch {
      // The badge is a nicety: a failed check (offline, old backend) must never disturb the app.
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    // State is set in the promise callback, i.e. after the network call, never during the effect itself.
    const check = () => {
      getUnreadCount()
        .then(setCount)
        .catch(() => {});
    };
    check();
    const timer = setInterval(check, POLL_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [token]);

  const value = useMemo(() => ({ unread, refresh }), [unread, refresh]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used inside <NotificationProvider>");
  }
  return context;
}
