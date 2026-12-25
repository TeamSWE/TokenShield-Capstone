"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  Check,
  ChevronsUpDown,
  Copy,
  FolderKanban,
  Gauge,
  KeyRound,
  LogOut,
  MoreHorizontal,
  Plus,
  ReceiptText,
  Shield,
  ShieldCheck,
  Terminal,
  TriangleAlert,
  X,
} from "lucide-react";
import { createApiKey } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useProjects } from "@/lib/project-context";
import type { TimeRange } from "@/lib/types";
import { useTokenShield } from "./TokenShieldContext";

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "FinOps Overview",
  "/dashboard/projects": "Projects & Workspaces",
  "/dashboard/playground": "Live Demo Playground",
  "/dashboard/logs": "Request & Security Audit Logs",
  "/dashboard/keys": "API Keys & Budget Guardrails",
  "/dashboard/resilience": "Resilience & Security Policies",
  "/dashboard/benchmarks": "Benchmarks (3-Baseline)",
};

const TIME_RANGES: TimeRange[] = ["1h", "24h", "7d", "30d"];

const NAV_LINKS = [
  { href: "/dashboard", label: "FinOps Overview", icon: Activity, key: "overview" },
  { href: "/dashboard/projects", label: "Projects", icon: FolderKanban, key: "projects" },
  { href: "/dashboard/playground", label: "Live Playground", icon: Terminal, key: "playground" },
  { href: "/dashboard/logs", label: "Request Logs", icon: ReceiptText, key: "logs" },
  { href: "/dashboard/keys", label: "API Keys & Budgets", icon: KeyRound, key: "keys" },
  {
    href: "/dashboard/resilience",
    label: "Resilience & Security",
    icon: Shield,
    key: "policies",
  },
  {
    href: "/dashboard/benchmarks",
    label: "Benchmarks (3-Baseline)",
    icon: Gauge,
    key: "benchmarks",
  },
] as const;

function SidebarNav({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  const isNavActive = (key: string) => {
    if (key === "overview") return pathname === "/dashboard";
    if (key === "projects") return pathname.startsWith("/dashboard/projects");
    if (key === "playground") return pathname.startsWith("/dashboard/playground");
    if (key === "logs") return pathname.startsWith("/dashboard/logs");
    if (key === "keys") return pathname.startsWith("/dashboard/keys");
    if (key === "policies")
      return pathname === "/dashboard/resilience" && tab !== "benchmarks";
    if (key === "benchmarks")
      return (
        pathname.startsWith("/dashboard/benchmarks") ||
        (pathname === "/dashboard/resilience" && tab === "benchmarks")
      );
    return false;
  };

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1">
      {NAV_LINKS.map((item) => {
        const Icon = item.icon;
        const isActive = isNavActive(item.key);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`flex items-center gap-2.5 px-3 py-2 rounded border transition-colors duration-state-change ease-state-change ${
              isActive
                ? "bg-surface-elevated border-border text-on-surface"
                : "border-transparent text-on-surface-muted hover:bg-surface-elevated hover:text-on-surface"
            }`}
          >
            <Icon
              className={`w-[18px] h-[18px] shrink-0 ${isActive ? "text-primary" : ""}`}
              aria-hidden="true"
            />
            <span className="font-label text-label-lg">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, hydrated, signOut } = useAuth();
  const { organization } = useProjects();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (hydrated && !session && !signingOut) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/dashboard")}`);
    }
  }, [hydrated, session, signingOut, router, pathname]);
  const {
    projects,
    selectedProject,
    setSelectedProjectId,
    projectsLive,
    timeRange,
    setTimeRange,
    health,
    healthLive,
    backendError,
    isCreateKeyModalOpen,
    openCreateKeyModal,
    closeCreateKeyModal,
    lastIssuedKey,
    setLastIssuedKey,
  } = useTokenShield();

  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [mobileProjectSheetOpen, setMobileProjectSheetOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState("Production-Service-Key");
  const [creatingKey, setCreatingKey] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pageTitle = PAGE_TITLES[pathname] ?? "FinOps Overview";

  const handleIssueKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newKeyName.trim();
    if (!trimmed || !selectedProject) {
      setIssueError("Select or create a project first.");
      return;
    }
    setCreatingKey(true);
    setIssueError(null);
    const res = await createApiKey(selectedProject.id, trimmed);
    setCreatingKey(false);

    if (res.live && res.data) {
      setIssuedSecret(res.data.plaintext_key);
      setLastIssuedKey(res.data);
    } else {
      setIssueError(res.error ?? "Failed to issue API key from backend.");
    }
  };

  const handleCloseModal = () => {
    setIssuedSecret(null);
    setIssueError(null);
    setCopied(false);
    closeCreateKeyModal();
  };

  const handleCopy = async () => {
    const val = issuedSecret ?? lastIssuedKey?.plaintext_key;
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unsupported in non-https contexts
    }
  };

  const isHealthy = healthLive && health?.status === "ok";

  return (
    <div className="min-h-screen bg-canvas text-on-surface flex flex-col md:flex-row">
      {/* Desktop Sticky Left Sidebar (hidden on mobile < md) */}
      <aside className="hidden md:flex md:w-sidebar-width shrink-0 bg-surface border-r border-border flex-col justify-between md:sticky md:top-0 md:h-screen md:overflow-y-auto">
        <div className="p-4 flex flex-col gap-gutter-md">
          {/* Brand Logo */}
          <Link href="/dashboard" className="flex items-center gap-2.5 px-2 py-1 rounded hover:bg-surface-elevated transition-colors">
            <div className="w-7 h-7 rounded bg-[#091224] border border-primary/40 flex items-center justify-center overflow-hidden shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/tokenshield-icon.png"
                alt="Kella | ኬላ"
                width={24}
                height={24}
                className="w-6 h-6 object-contain"
              />
            </div>
            <span className="font-title text-title-sm tracking-tight font-bold whitespace-nowrap">
              <span className="text-on-surface">Kella</span>
              <span className="text-amber-400/90 mx-1 font-normal">|</span>
              <span className="text-cyan-400">ኬላ</span>
            </span>
          </Link>

          {/* Project Switcher Dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={projectMenuOpen}
              onClick={() => setProjectMenuOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded bg-canvas border border-border text-on-surface hover:bg-surface-elevated transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${projectsLive ? "bg-success" : "bg-warning"}`}
                  aria-hidden="true"
                />
                <span className="font-label text-label-lg text-on-surface truncate">
                  {selectedProject?.name ?? "No Project"}
                </span>
              </div>
              <ChevronsUpDown className="w-4 h-4 text-on-surface-muted shrink-0" aria-hidden="true" />
            </button>

            {projectMenuOpen && (
              <div
                role="listbox"
                aria-label="Select Project"
                className="absolute left-0 right-0 mt-1 z-30 rounded bg-surface-elevated border border-border shadow-lg py-1"
              >
                {projects.map((proj) => {
                  const active = proj.id === selectedProject?.id;
                  const envShort =
                    proj.environment === "production"
                      ? "PROD"
                      : proj.environment === "staging"
                        ? "STG"
                        : "DEV";
                  const envBadgeClass =
                    proj.environment === "production"
                      ? "bg-success-container text-on-success-container"
                      : proj.environment === "staging"
                        ? "bg-warning-container text-on-warning-container"
                        : "bg-surface text-on-surface-muted border border-border";
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedProjectId(proj.id);
                        setProjectMenuOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 font-label text-label-sm transition-colors ${
                        active
                          ? "bg-primary-container text-on-primary-container"
                          : "text-on-surface-muted hover:bg-surface hover:text-on-surface"
                      }`}
                    >
                      <span className="truncate">{proj.name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${envBadgeClass}`}>
                          {envShort}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
                <div className="mt-1 pt-1 border-t border-border">
                  <Link
                    href="/dashboard/projects?new=1"
                    onClick={() => setProjectMenuOpen(false)}
                    className="w-full px-3 py-1.5 flex items-center gap-1.5 font-label text-label-sm text-primary hover:bg-surface transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Create New Project</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Primary Navigation */}
          <Suspense fallback={<div className="h-60" />}>
            <SidebarNav pathname={pathname} />
          </Suspense>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-border flex flex-col gap-2.5">
          {/* System Health Pill */}
          <div
            role="status"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-border w-full ${
              isHealthy
                ? "bg-success-container text-on-success-container"
                : "bg-warning-container text-on-warning-container"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${isHealthy ? "bg-success" : "bg-warning"}`}
              aria-hidden="true"
            />
            <span className="font-body text-body-sm font-medium whitespace-nowrap truncate">
              {isHealthy
                ? "Gateway Online (DB + Redis)"
                : healthLive
                  ? "Gateway Degraded (Check Deps)"
                  : "Gateway Offline"}
            </span>
          </div>

          {/* Org Tier Badge */}
          <div
            role="status"
            className="inline-flex items-center justify-between px-2.5 py-1 rounded bg-surface-elevated text-on-surface-muted border border-border w-full"
          >
            <span className="font-label text-label-sm truncate">
              {organization?.name || (projectsLive ? "Live SaaS Control Plane" : "Waiting for Backend")}
            </span>
          </div>

          {/* User Profile & Session Controls */}
          <div className="flex flex-col gap-2 pt-1 px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-surface-elevated border border-border flex items-center justify-center shrink-0 overflow-hidden">
                {session?.image ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={session.image}
                    alt={session.name}
                    width={28}
                    height={28}
                    className="w-7 h-7 object-cover"
                  />
                ) : (
                  <span className="font-mono text-mono-sm text-on-surface">
                    {(session?.name || "SG")
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-title text-title-sm text-on-surface truncate">
                  {session?.name || "Developer"}
                </p>
                {session?.email && (
                  <p className="font-mono text-[10px] text-on-surface-muted truncate">
                    {session.email}
                  </p>
                )}
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`font-mono text-[10px] uppercase px-1.5 py-0.2 rounded ${
                      session?.role === "admin"
                        ? "bg-primary-container text-on-primary-container"
                        : "bg-surface-elevated text-on-surface-muted border border-border"
                    }`}
                  >
                    {session?.role || "developer"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                title="Sign Out"
                aria-label="Sign Out"
                onClick={async () => {
                  setSigningOut(true);
                  await signOut();
                  router.replace("/");
                  router.refresh();
                }}
                className="p-1.5 rounded text-on-surface-muted hover:text-error hover:bg-error-container/50 transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {session?.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded bg-primary-container/60 border border-primary/40 font-label text-label-sm text-on-primary-container hover:bg-primary-container transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>Switch to Admin</span>
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Native Compact Top Header (< md) */}
        <header className="md:hidden sticky top-0 z-30 pt-safe bg-[#09090B]/95 backdrop-blur-md border-b border-white/10 px-4 h-[52px] flex items-center justify-between gap-2 shrink-0">
          <h1 className="font-headline text-title-sm text-on-surface truncate min-w-0">
            {pageTitle}
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileProjectSheetOpen(true)}
              aria-label="Switch project"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-full bg-surface border border-border font-label text-label-sm text-on-surface active:opacity-75 max-w-[145px]"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${projectsLive ? "bg-success" : "bg-warning"}`}
                aria-hidden="true"
              />
              <span className="truncate">{selectedProject?.name ?? "Project"}</span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-on-surface-muted shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMoreOpen(true)}
              aria-label="Open account and navigation menu"
              className="w-9 h-9 rounded-full bg-surface border border-border flex items-center justify-center overflow-hidden active:opacity-75 shrink-0"
            >
              {session?.image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={session.image}
                  alt={session.name}
                  width={36}
                  height={36}
                  className="w-9 h-9 object-cover"
                />
              ) : (
                <span className="font-mono text-[11px] text-on-surface">
                  {(session?.name || "U")
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Desktop Sticky Top Header Bar (>= md) */}
        <header className="hidden md:flex sticky top-0 z-30 min-h-topbar-height border-b border-border bg-canvas/90 backdrop-blur-md px-page-margin py-2.5 flex-wrap items-center justify-between gap-gutter-md shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-body text-body-sm text-on-surface-muted">
              {selectedProject?.name ?? "Workspace"}
            </span>
            <span className="font-body text-body-sm text-on-surface-disabled">/</span>
            <h1 className="font-headline text-headline-md text-on-surface">{pageTitle}</h1>
          </div>

          <div className="flex items-center gap-gutter-sm">
            <div
              role="group"
              aria-label="Time range"
              className="inline-flex items-center p-0.5 rounded bg-surface border border-border"
            >
              {TIME_RANGES.map((range) => {
                const active = timeRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTimeRange(range)}
                    className={`px-2.5 py-1 rounded-sm font-mono text-mono-sm transition-colors duration-state-change ${
                      active
                        ? "bg-surface-elevated border border-border text-on-surface"
                        : "text-on-surface-muted hover:text-on-surface"
                    }`}
                  >
                    {range}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={openCreateKeyModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create API Key</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-page-margin pb-24 md:pb-8 flex flex-col gap-gutter-md min-w-0">
          {!healthLive && backendError && (
            <div
              role="alert"
              className="px-4 py-2.5 rounded-md bg-error-container/70 border border-error/40 font-body text-body-sm text-on-error-container flex items-center justify-between gap-2"
            >
              <span>
                Backend API unreachable ({backendError}). Start FastAPI on port 8000 to stream live
                telemetry.
              </span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Fixed Native Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-[#09090B]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="grid grid-cols-5 h-16">
          {[
            { href: "/dashboard", label: "Overview", icon: Activity, match: pathname === "/dashboard" },
            { href: "/dashboard/projects", label: "Projects", icon: FolderKanban, match: pathname.startsWith("/dashboard/projects") },
            { href: "/dashboard/playground", label: "Playground", icon: Terminal, match: pathname.startsWith("/dashboard/playground") },
            { href: "/dashboard/logs", label: "Logs", icon: ReceiptText, match: pathname.startsWith("/dashboard/logs") },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={tab.match ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] active:opacity-75 transition-colors ${
                  tab.match ? "text-primary" : "text-on-surface-muted"
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="font-label text-[10px] leading-none">{tab.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMoreOpen(true)}
            aria-label="More options"
            className={`flex flex-col items-center justify-center gap-1 min-h-[44px] active:opacity-75 transition-colors ${
              mobileMoreOpen ||
              pathname.startsWith("/dashboard/keys") ||
              pathname.startsWith("/dashboard/resilience") ||
              pathname.startsWith("/dashboard/benchmarks")
                ? "text-primary"
                : "text-on-surface-muted"
            }`}
          >
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-[10px] leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Project Switcher Bottom Sheet */}
      {mobileProjectSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Switch Project"
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setMobileProjectSheetOpen(false)}
        >
          <div
            className="w-full bg-surface border-t border-border rounded-t-2xl max-h-[88svh] overflow-y-auto overscroll-contain pb-safe p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-border mx-auto mb-1" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <span className="font-headline text-headline-md text-on-surface">
                Switch Project
              </span>
              <button
                type="button"
                aria-label="Close project switcher"
                onClick={() => setMobileProjectSheetOpen(false)}
                className="p-2 text-on-surface-muted"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="divide-y divide-border">
              {projects.map((proj) => {
                const active = proj.id === selectedProject?.id;
                const envShort =
                  proj.environment === "production"
                    ? "PROD"
                    : proj.environment === "staging"
                      ? "STG"
                      : "DEV";
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      setSelectedProjectId(proj.id);
                      setMobileProjectSheetOpen(false);
                    }}
                    className="w-full py-3.5 px-2 flex items-center justify-between text-left active:opacity-75"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          active ? "bg-primary" : "bg-border"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-label text-body-md text-on-surface truncate">
                        {proj.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-elevated border border-border text-on-surface-muted">
                        {envShort}
                      </span>
                      {active && <Check className="w-4 h-4 text-primary" aria-hidden="true" />}
                    </div>
                  </button>
                );
              })}
            </div>

            <Link
              href="/dashboard/projects?new=1"
              onClick={() => setMobileProjectSheetOpen(false)}
              className="mt-1 w-full min-h-[44px] rounded bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 active:opacity-80"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Project</span>
            </Link>
          </div>
        </div>
      )}

      {/* Mobile More Menu Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More Navigation"
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-surface border-t border-border rounded-t-2xl max-h-[88svh] overflow-y-auto overscroll-contain pb-safe p-4 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-border mx-auto mb-1" aria-hidden="true" />
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="min-w-0">
                <p className="font-title text-title-sm text-on-surface truncate">
                  {session?.name || "Developer"}
                </p>
                {session?.email && (
                  <p className="font-mono text-mono-sm text-on-surface-muted truncate">
                    {session.email}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMoreOpen(false)}
                className="p-2 text-on-surface-muted"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col divide-y divide-border">
              {[
                { href: "/dashboard/keys", label: "API Keys & Providers", icon: KeyRound },
                { href: "/dashboard/resilience", label: "Resilience & Security", icon: Shield },
                { href: "/dashboard/benchmarks", label: "Benchmarks (3-Baseline)", icon: Gauge },
                { href: "/docs", label: "Developer Docs", icon: ReceiptText },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMoreOpen(false)}
                    className="min-h-[48px] px-2 flex items-center gap-3 font-label text-body-md text-on-surface active:opacity-75"
                  >
                    <Icon className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {session?.role === "admin" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMoreOpen(false)}
                  className="min-h-[48px] px-2 flex items-center gap-3 font-label text-body-md text-primary active:opacity-75"
                >
                  <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>Admin Console</span>
                </Link>
              )}
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  openCreateKeyModal();
                }}
                className="w-full min-h-[44px] rounded bg-primary text-on-primary font-label text-label-lg flex items-center justify-center gap-2 active:opacity-80"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create API Key</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  setMobileMoreOpen(false);
                  setSigningOut(true);
                  await signOut();
                  router.replace("/");
                  router.refresh();
                }}
                className="w-full min-h-[44px] rounded border border-border bg-canvas text-error font-label text-label-lg flex items-center justify-center gap-2 active:opacity-80"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create API Key Modal (Bottom Sheet on mobile, centered dialog on md+) */}
      {isCreateKeyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-md bg-surface border-t md:border border-border rounded-t-2xl md:rounded-md max-h-[88svh] overflow-y-auto overscroll-contain pb-safe p-5 flex flex-col gap-4">
            <div className="md:hidden w-10 h-1 rounded-full bg-border mx-auto" aria-hidden="true" />
            <header className="flex items-center justify-between gap-2 pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <h3 id="modal-title" className="font-headline text-headline-md text-on-surface">
                  {issuedSecret ? "New API Key Created" : "Issue Project API Key"}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={handleCloseModal}
                className="p-1 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated transition-colors"
              >
                <X className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            </header>

            {!issuedSecret ? (
              <form onSubmit={handleIssueKey} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="issue-key-name"
                    className="font-label text-label-sm uppercase text-on-surface-muted"
                  >
                    Key Label ({selectedProject?.name ?? "No Project"})
                  </label>
                  {issueError && (
                    <div
                      role="alert"
                      className="px-3 py-2 rounded bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
                    >
                      {issueError}
                    </div>
                  )}
                  <input
                    id="issue-key-name"
                    type="text"
                    required
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. Production Web App"
                    className="w-full rounded bg-canvas border border-border px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Keys are stored on the server as salted SHA-256 digests only. The plaintext secret
                  will be displayed once upon creation.
                </p>
                <footer className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="px-3.5 py-2 rounded bg-canvas border border-border font-label text-label-lg text-on-surface hover:bg-surface-elevated"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingKey}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60"
                  >
                    {creatingKey ? "Issuing..." : "Generate Secret Key"}
                  </button>
                </footer>
              </form>
            ) : (
              <>
                <div className="px-3 py-2.5 rounded bg-warning-container border border-border flex items-start gap-2">
                  <TriangleAlert
                    className="w-[18px] h-[18px] text-warning shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="font-body text-body-sm text-on-warning-container">
                    Copy this plaintext key now. It is stored as a salted SHA-256 hash and will not
                    be shown again.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-sm uppercase text-on-surface-muted">
                    Plaintext Secret Key
                  </span>
                  <div className="flex items-center gap-2 p-2.5 rounded bg-canvas border border-border">
                    <code className="flex-1 font-mono text-mono-sm text-on-surface truncate">
                      {issuedSecret}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface-elevated border border-border font-label text-label-sm text-on-surface hover:bg-surface transition-colors shrink-0"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-success" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>

                <footer className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-colors"
                  >
                    Done, I saved this key
                  </button>
                </footer>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
