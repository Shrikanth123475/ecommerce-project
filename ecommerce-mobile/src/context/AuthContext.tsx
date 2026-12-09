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
  /** An approved seller. */
  isMerchant: boolean;
  isAdmin: boolean;
  /** Each login page passes its own role: accounts of the other role are rejected before the session starts. */
  signIn: (email: string, password: string, requireRole?: Role) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (input: ProfileInput) => Promise<void>;
};

export type Role = "CUSTOMER" | "MERCHANT" | "ADMIN";

const LOGIN_PAGE: Record<Role, string> = {
  CUSTOMER: "customer login",
  MERCHANT: "merchant login",
  ADMIN: "admin login",
};
const ARTICLE: Record<Role, string> = { CUSTOMER: "a customer", MERCHANT: "a merchant", ADMIN: "an admin" };

// The account is real but belongs to a different login page.
export class WrongLoginError extends Error {
  constructor(actual: Role) {
    super(`This is ${ARTICLE[actual]} account. Please use the ${LOGIN_PAGE[actual]}.`);
  }
}

// A seller account that an admin hasn't approved (yet) can't start a session.
export class SellerNotApprovedError extends Error {
  constructor(status: "PENDING" | "REJECTED") {
    super(
      status === "PENDING"
        ? "Your seller application is waiting for admin approval. You can sign in once it is approved."
        : "Your seller application was not approved, or your access was withdrawn. Please contact the admin.",
    );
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
          if (profile.role === "MERCHANT" && profile.sellerStatus && profile.sellerStatus !== "APPROVED") {
            // The seller was rejected (or is still pending) since the last visit: don't restore the session.
            await clearToken();
          } else {
            setToken(stored);
            setUser(profile);
          }
        }
      } catch {
        await clearToken();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string, requireRole?: Role) => {
    const newToken = await authService.login(email.trim(), password);
    await saveToken(newToken);
    try {
      const profile = await authService.getProfile();
      const actual: Role = profile.role ?? "CUSTOMER";
      if (requireRole && actual !== requireRole) {
        throw new WrongLoginError(actual);
      }
      if (actual === "MERCHANT" && profile.sellerStatus && profile.sellerStatus !== "APPROVED") {
        throw new SellerNotApprovedError(profile.sellerStatus);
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
    () => ({ token, user, loading, isMerchant: user?.role === "MERCHANT" && user.sellerStatus === "APPROVED", isAdmin: user?.role === "ADMIN", signIn, signUp, signOut, updateProfile }),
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
