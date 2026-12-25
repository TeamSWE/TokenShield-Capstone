"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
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

const STORAGE_KEY = "tokenshield.auth.session.v1";

export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (!parsed.email || !parsed.role) return null;
    return {
      name: parsed.name || "Developer User",
      email: parsed.email,
      image: parsed.image ?? null,
      role: parsed.role === "admin" ? "admin" : "developer",
      organization: parsed.organization || "Production-Bot",
      plan:
        parsed.plan === "indie" || parsed.plan === "enterprise" ? parsed.plan : "startup",
      createdAt: parsed.createdAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

interface AuthContextValue {
  session: AuthSession | null;
  hydrated: boolean;
  signIn: (session: AuthSession) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: betterSession, isPending } = useBetterAuthSession();
  const [demoSession, setDemoSession] = useState<AuthSession | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setDemoSession(getStoredSession());
    setHydrated(true);
  }, []);

  const resolvedSession = useMemo<AuthSession | null>(() => {
    if (betterSession?.user) {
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
    }
    return demoSession;
  }, [betterSession, demoSession]);

  const signIn = useCallback((nextSession: AuthSession) => {
    saveSession(nextSession);
    setDemoSession(nextSession);
  }, []);

  const signOut = useCallback(async () => {
    clearSession();
    setDemoSession(null);
    try {
      await betterAuthSignOut();
    } catch {
      // ignore if no server session cookie was active
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session: resolvedSession,
      hydrated: hydrated && !isPending,
      signIn,
      signOut,
    }),
    [resolvedSession, hydrated, isPending, signIn, signOut]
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
