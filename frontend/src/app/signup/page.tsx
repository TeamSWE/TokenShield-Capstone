"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { useAuth, type PlanTier } from "@/lib/auth";
import { signUp as betterAuthSignUp } from "@/lib/auth-client";

function parsePlanParam(value: string | null): PlanTier {
  if (value === "indie" || value === "enterprise" || value === "startup") {
    return value;
  }
  return "startup";
}

function SignupFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, hydrated } = useAuth();

  useEffect(() => {
    if (hydrated && session) {
      router.replace("/dashboard");
    }
  }, [hydrated, session, router]);

  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [plan, setPlan] = useState<PlanTier>(() => parsePlanParam(searchParams.get("plan")));
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const paramPlan = searchParams.get("plan");
    if (paramPlan) {
      setPlan(parsePlanParam(paramPlan));
    }
  }, [searchParams]);

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return score;
  }, [password]);

  const strengthLabel =
    strength <= 1 ? "Weak" : strength === 2 ? "Fair" : strength === 3 ? "Good" : "Strong";
  const strengthColor =
    strength <= 1
      ? "bg-error"
      : strength === 2
        ? "bg-warning"
        : strength === 3
          ? "bg-primary"
          : "bg-success";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (organization.trim().length < 2) {
      setError("Please enter your organization or project name.");
      return;
    }
    if (!email.trim().includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please accept the terms to continue.");
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const res = await betterAuthSignUp.email({
        name: fullName.trim(),
        email: email.trim(),
        password,
        callbackURL: "/dashboard",
      });
      if (res?.error) {
        setError(res.error.message || "Could not create account.");
        setSubmitting(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Create your account">
      {error && (
        <div
          role="alert"
          className="px-3 py-2 rounded-md bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
        >
          {error}
        </div>
      )}

      {/* Social Login Buttons (Google, GitHub, Telegram) */}
      <SocialAuthButtons onError={setError} callbackURL="/dashboard" />

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-0.5">
            <label htmlFor="signup-name" className="font-label text-label-sm text-on-surface">
              Name
            </label>
            <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
              <input
                id="signup-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your name"
                className="w-full h-12 md:h-auto bg-transparent py-1.5 pr-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
              />
              <Check
                className={`w-3.5 h-3.5 shrink-0 ${
                  fullName.trim().length >= 2 ? "text-success" : "text-on-surface-disabled/50"
                }`}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex flex-col gap-0.5">
            <label htmlFor="signup-org" className="font-label text-label-sm text-on-surface">
              Project
            </label>
            <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
              <input
                id="signup-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="Production-Bot"
                className="w-full h-12 md:h-auto bg-transparent py-1.5 pr-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
              />
              <Check
                className={`w-3.5 h-3.5 shrink-0 ${
                  organization.trim().length >= 2 ? "text-success" : "text-on-surface-disabled/50"
                }`}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <label htmlFor="signup-email" className="font-label text-label-sm text-on-surface">
            E-mail Address
          </label>
          <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full h-12 md:h-auto bg-transparent py-1.5 pr-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
            />
            <Check
              className={`w-3.5 h-3.5 shrink-0 ${
                email.includes("@") && email.includes(".")
                  ? "text-success"
                  : "text-on-surface-disabled/50"
              }`}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="signup-password" className="font-label text-label-sm text-on-surface">
            Password
          </label>
          <div className="flex items-center border-b border-primary/50 focus-within:border-primary transition-colors">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full h-12 md:h-auto bg-transparent py-1.5 pr-2 font-body text-body-sm text-on-surface placeholder:text-on-surface-disabled focus:outline-none"
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="p-1 text-on-surface-muted hover:text-on-surface"
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <Check
              className={`w-3.5 h-3.5 ml-1 shrink-0 ${
                password.length >= 8 ? "text-success" : "text-on-surface-disabled/50"
              }`}
              aria-hidden="true"
            />
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-1 rounded-full ${
                    password.length > 0 && strength >= step ? strengthColor : "bg-border"
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-on-surface-muted">
              {password.length > 0 ? strengthLabel : "Min 8 chars"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="signup-plan" className="font-label text-label-sm text-on-surface-muted">
            Simulated Tier
          </label>
          <select
            id="signup-plan"
            value={plan}
            onChange={(e) => setPlan(e.target.value as PlanTier)}
            className="w-full rounded-md bg-canvas border border-border px-3 py-1.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
          >
            <option value="indie">Indie / Student — $0/mo (Simulated)</option>
            <option value="startup">Startup — $49/mo (Simulated, Popular)</option>
            <option value="enterprise">Enterprise — $199/mo (Simulated)</option>
          </select>
        </div>

        <label className="inline-flex items-start gap-2 cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 rounded border-border bg-canvas text-primary focus:ring-primary"
          />
          <span className="font-body text-body-sm text-on-surface-muted">
            By signing up, I agree to the open-source workspace{" "}
            <span className="text-primary">Terms &amp; Conditions</span>.
          </span>
        </label>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#1D6CE0] to-[#3B82F6] text-white font-label text-label-lg shadow-[0_6px_20px_rgba(37,99,235,0.4)] hover:opacity-95 transition-opacity disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {submitting ? "Creating..." : "Sign Up"}
          </button>
          <Link
            href="/login"
            className="w-full py-2.5 px-4 rounded-full bg-transparent border border-border text-center font-label text-label-lg text-on-surface hover:bg-surface-elevated hover:border-primary/60 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas flex items-center justify-center font-mono text-mono-sm text-on-surface-muted">
          Loading Kella | ኬላ signup...
        </div>
      }
    >
      <SignupFormContent />
    </Suspense>
  );
}
