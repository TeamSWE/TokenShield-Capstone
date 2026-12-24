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
      setError("Please enter a valid email address.");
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

  const handleOAuthLogin = (provider: "Google" | "GitHub" | "Telegram") => {
    signIn({
      name: `${provider} User`,
      email: `${provider.toLowerCase()}@kella.dev`,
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
      title="Sign in"
      subtitle="Enter your credentials to access your Kella | ኬላ console"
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
          <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full bg-transparent py-2.5 pr-2 font-body text-body-md text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
            />
            <Check
              className={`w-4 h-4 shrink-0 transition-colors ${
                emailValid ? "text-success" : "text-on-surface-disabled/40"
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
          <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full bg-transparent py-2.5 pr-2 font-body text-body-md text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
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
                passwordValid ? "text-success" : "text-on-surface-disabled/40"
              }`}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-border bg-canvas text-primary focus:ring-primary"
            />
            <span className="font-body text-body-sm text-on-surface-muted">Remember me</span>
          </label>
          <Link href="/signup" className="font-label text-label-sm text-primary hover:underline">
            Need an account? Sign up
          </Link>
        </div>

        <button
          type="submit"
          className="w-full py-3 px-6 rounded-full bg-gradient-to-r from-[#1D6CE0] to-[#3B82F6] text-white font-label text-label-lg shadow-[0_6px_22px_rgba(37,99,235,0.4)] hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Sign In
        </button>
      </form>

      {/* Social OAuth Buttons: Google, GitHub, Telegram */}
      <div className="flex flex-col gap-3">
        <div className="relative flex items-center justify-center">
          <span className="w-full border-t border-border" aria-hidden="true" />
          <span className="bg-[#09090B] px-3 font-mono text-[11px] uppercase tracking-wider text-on-surface-muted whitespace-nowrap">
            Or continue with
          </span>
          <span className="w-full border-t border-border" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {/* Google */}
          <button
            type="button"
            onClick={() => handleOAuthLogin("Google")}
            aria-label="Continue with Google"
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface border border-border hover:border-primary/60 hover:bg-surface-elevated transition-colors font-label text-label-sm text-on-surface"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
              />
              <path
                fill="#34A853"
                d="M3.6 7.4l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.5 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.4z"
              />
              <path
                fill="#FBBC05"
                d="M12 21.5c2.5 0 4.6-.8 6.1-2.2l-2.8-2.3c-.8.5-1.8.9-3.3.9-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.5 3 4.7 5.1 8.6 5.1z"
              />
              <path
                fill="#4285F4"
                d="M21.1 14.2c0-.5-.1-.9-.1-1.3H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l2.8 2.3c1.7-1.6 3-4 3-7.8z"
              />
            </svg>
            <span>Google</span>
          </button>

          {/* GitHub */}
          <button
            type="button"
            onClick={() => handleOAuthLogin("GitHub")}
            aria-label="Continue with GitHub"
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface border border-border hover:border-primary/60 hover:bg-surface-elevated transition-colors font-label text-label-sm text-on-surface"
          >
            <svg
              className="w-4 h-4 shrink-0 fill-current text-on-surface"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            <span>GitHub</span>
          </button>

          {/* Telegram */}
          <button
            type="button"
            onClick={() => handleOAuthLogin("Telegram")}
            aria-label="Continue with Telegram"
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface border border-border hover:border-primary/60 hover:bg-surface-elevated transition-colors font-label text-label-sm text-on-surface"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="#26A5E4" />
              <path
                fill="#FFFFFF"
                d="M16.9 7.8L15 16.7c-.1.6-.5.8-1 .5l-2.8-2.1-1.3 1.3c-.2.2-.3.3-.6.3l.2-2.8 5.2-4.7c.2-.2-.1-.3-.4-.1L8 13.1l-2.7-.9c-.6-.2-.6-.6.1-.9l10.6-4.1c.5-.2.9.1.9.6z"
              />
            </svg>
            <span>Telegram</span>
          </button>
        </div>
      </div>

      {/* Quick Demo Access */}
      <div className="pt-3 border-t border-border flex flex-col gap-2">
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
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-surface border border-border font-label text-label-sm text-on-surface hover:border-success/60 hover:bg-surface-elevated transition-colors"
          >
            <Terminal className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <span>Continue as Developer</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDemo("admin")}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-surface border border-border font-label text-label-sm text-on-surface hover:border-primary/60 hover:bg-surface-elevated transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Continue as Admin</span>
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
