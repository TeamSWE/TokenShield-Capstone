"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, ShieldCheck, Terminal } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { useAuth, type UserRole } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const emailValid = email.trim().includes("@") && email.trim().includes(".");
  const passwordValid = password.length >= 6;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!emailValid) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (!passwordValid) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setError(null);

    const displayName = cleanEmail
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

    signIn({
      name: displayName || "Developer User",
      email: cleanEmail,
      role: "developer",
      organization: "Production-Bot",
      plan: "startup",
      createdAt: new Date().toISOString(),
    });
    router.push("/dashboard");
  };

  const handleQuickDemo = (role: UserRole) => {
    signIn({
      name: role === "admin" ? "Samuel G. (Admin)" : "Fiteh Dev",
      email: role === "admin" ? "admin@kella.dev" : "dev@kella.dev",
      role,
      organization: "Production-Bot",
      plan: "startup",
      createdAt: new Date().toISOString(),
    });
    router.push(role === "admin" ? "/admin" : "/dashboard");
  };

  return (
    <AuthShell
      title="Sign in to your account"
      subtitle="Access Kella | ኬላ FinOps analytics and gateway guardrails"
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {error && (
          <div
            role="alert"
            className="px-3 py-2 rounded-md bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
          >
            {error}
          </div>
        )}

        {/* Underline Input: Email */}
        <div className="flex flex-col gap-1">
          <label htmlFor="login-email" className="font-label text-label-sm text-on-surface">
            E-mail Address
          </label>
          <div className="relative flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full bg-transparent py-2 pr-7 font-body text-body-md text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
            />
            <Check
              className={`w-4 h-4 shrink-0 transition-colors ${
                emailValid ? "text-success" : "text-on-surface-disabled/50"
              }`}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Underline Input: Password */}
        <div className="flex flex-col gap-1">
          <label htmlFor="login-password" className="font-label text-label-sm text-on-surface">
            Password
          </label>
          <div className="relative flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full bg-transparent py-2 pr-14 font-body text-body-md text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="p-1 text-on-surface-muted hover:text-on-surface"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <Check
              className={`w-4 h-4 ml-1 shrink-0 transition-colors ${
                passwordValid ? "text-success" : "text-on-surface-disabled/50"
              }`}
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Remember Me */}
        <div className="flex items-center justify-between pt-0.5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-border bg-canvas text-primary focus:ring-primary"
            />
            <span className="font-body text-body-sm text-on-surface-muted">
              Keep me signed in on this device
            </span>
          </label>
        </div>

        {/* Dual Pill Action Buttons (Matching Reference Layout) */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#1D6CE0] to-[#3B82F6] text-white font-label text-label-lg shadow-[0_6px_20px_rgba(37,99,235,0.4)] hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Sign In
          </button>
          <Link
            href="/signup"
            className="w-full py-2.5 px-4 rounded-full bg-transparent border border-border text-center font-label text-label-lg text-on-surface hover:bg-surface-elevated hover:border-primary/60 transition-colors"
          >
            Sign Up
          </Link>
        </div>
      </form>

      {/* Quick Demo Access */}
      <div className="pt-4 border-t border-border flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] uppercase tracking-wider text-on-surface-muted">
            Quick Demo Access
          </span>
          <span className="font-mono text-[11px] text-on-surface-disabled">Capstone Review</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleQuickDemo("developer")}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-canvas/80 border border-border font-label text-label-sm text-on-surface hover:border-success/60 hover:bg-surface-elevated transition-colors"
          >
            <Terminal className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <span>Continue as Developer</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDemo("admin")}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-canvas/80 border border-border font-label text-label-sm text-on-surface hover:border-primary/60 hover:bg-surface-elevated transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Continue as Admin</span>
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
