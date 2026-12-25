"use client";

import React, { createContext, useCallback, useContext, useMemo } from "react";
import { signOut as betterAuthSignOut, useSession as useBetterAuthSession } from "@/lib/auth-client";

export type UserRole = "developer" | "admin";
export type PlanTier = "indie" | "startup" | "enterprise";

export interface AuthSession {
  name: string;
  email: string;
  image?: string | null;
  role: UserRole;
  organization: string;
  plan: PlanTier;
  createdAt: string;
}

interface AuthContextValue {
  session: AuthSession | null;
  hydrated: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: betterSession, isPending } = useBetterAuthSession();

  const resolvedSession = useMemo<AuthSession | null>(() => {
    if (!betterSession?.user) return null;
    const userObj = betterSession.user as typeof betterSession.user & { role?: string };
    return {
      name: userObj.name || userObj.email || "Developer",
      email: userObj.email,
      image: userObj.image ?? null,
      role: userObj.role === "admin" ? "admin" : "developer",
      organization: "Production-Bot",
      plan: "startup",
      createdAt: userObj.createdAt
        ? new Date(userObj.createdAt).toISOString()
        : new Date().toISOString(),
    };
  }, [betterSession]);

  const signOut = useCallback(async () => {
    await betterAuthSignOut();
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session: resolvedSession,
      hydrated: !isPending,
      signOut,
    }),
    [resolvedSession, isPending, signOut]
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
