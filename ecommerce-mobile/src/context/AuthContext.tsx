import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { setSessionExpiredHandler } from "@/services/api";
import * as authService from "@/services/authService";
import type { ProfileInput, RegisterInput, User } from "@/services/authService";
import { clearToken, getToken, saveToken } from "@/storage/authStorage";

import { useToast } from "./ToastContext";

type AuthContextValue = {
  token: string | null;
  user: User | null;
  loading: boolean;
  isMerchant: boolean;
  /** Pass role "MERCHANT" for the merchant login page: other accounts are rejected before the session starts. */
  signIn: (email: string, password: string, requireRole?: "MERCHANT") => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (input: ProfileInput) => Promise<void>;
};

export class NotMerchantError extends Error {
  constructor() {
    super("This account is not a merchant account. Please use the customer login.");
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const signOut = useCallback(async () => {
    await clearToken();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      signOut().then(() => toast.show("Your session expired. Please log in again.", "info"));
    });
    return () => setSessionExpiredHandler(null);
  }, [signOut, toast]);

  useEffect(() => {
    (async () => {
      try {
        const stored = await getToken();
        if (stored) {
          const profile = await authService.getProfile();
          setToken(stored);
          setUser(profile);
        }
      } catch {
        await clearToken();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string, requireRole?: "MERCHANT") => {
    const newToken = await authService.login(email.trim(), password);
    await saveToken(newToken);
    try {
      const profile = await authService.getProfile();
      if (requireRole && profile.role !== requireRole) {
        throw new NotMerchantError();
      }
      setUser(profile);
      setToken(newToken);
    } catch (error) {
      await clearToken();
      throw error;
    }
  }, []);

  const signUp = useCallback(
    async (input: RegisterInput) => {
      await authService.register({ ...input, email: input.email.trim() });
      await signIn(input.email, input.password);
    },
    [signIn],
  );

  const updateProfile = useCallback(async (input: ProfileInput) => {
    setUser(await authService.updateProfile(input));
  }, []);

  const value = useMemo(
    () => ({ token, user, loading, isMerchant: user?.role === "MERCHANT", signIn, signUp, signOut, updateProfile }),
    [token, user, loading, signIn, signUp, signOut, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return context;
}
