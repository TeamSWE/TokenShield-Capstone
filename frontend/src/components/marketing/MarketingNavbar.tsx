"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TokenShieldLogo } from "./TokenShieldLogo";

const NAV_ROUTES = [
  { href: "/", label: "Home" },
  { href: "/features", label: "Features" },
  { href: "/how-it-works", label: "How It Works" },
  { href: "/benchmarks", label: "Benchmarks" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function MarketingNavbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHome = pathname === "/";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <header
        className={cn(
          "z-40 w-full transition-colors",
          isHome
            ? "fixed top-0 left-0 right-0 bg-transparent border-b border-transparent"
            : "sticky top-0 bg-canvas/90 backdrop-blur-md border-b border-border/80"
        )}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <TokenShieldLogo href="/" />

          {/* Desktop Links */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1.5">
            {NAV_ROUTES.map((route) => {
              const active = isActive(route.href);
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "px-3 py-1.5 rounded font-label text-label-lg transition-colors",
                    active
                      ? isHome
                        ? "bg-surface/65 backdrop-blur-md border border-border/70 text-on-surface"
                        : "bg-surface-elevated border border-border text-on-surface"
                      : "border border-transparent text-on-surface-muted hover:text-on-surface hover:bg-surface/50"
                  )}
                >
                  {route.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/login"
              className="px-3.5 py-2 rounded font-label text-label-lg text-on-surface-muted hover:text-on-surface hover:bg-surface/60 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95 transition-opacity"
            >
              <span>Get Started Free</span>
            </Link>
          </div>

          {/* Mobile Toggle */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded bg-surface/80 backdrop-blur-md border border-border text-on-surface-muted hover:text-on-surface"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Full-Screen Navigation Sheet (rendered outside header so backdrop-blur never traps fixed positioning) */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="md:hidden fixed inset-0 z-50 bg-[#09090B] pt-safe pb-safe px-5 py-4 flex flex-col justify-between overflow-y-auto"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between h-12 border-b border-border pb-2">
              <TokenShieldLogo href="/" />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="w-11 h-11 rounded bg-surface border border-border flex items-center justify-center text-on-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav aria-label="Mobile routes" className="flex flex-col divide-y divide-border">
              {NAV_ROUTES.map((route) => {
                const active = isActive(route.href);
                return (
                  <Link
                    key={route.href}
                    href={route.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "min-h-[48px] px-2 flex items-center justify-between font-label text-base transition-colors active:opacity-75",
                      active ? "text-primary font-semibold" : "text-on-surface"
                    )}
                  >
                    <span>{route.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-border flex flex-col gap-2.5">
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="w-full min-h-[48px] rounded border border-border bg-surface font-label text-label-lg text-on-surface flex items-center justify-center active:opacity-80"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileOpen(false)}
              className="w-full min-h-[48px] rounded bg-primary font-label text-label-lg text-on-primary flex items-center justify-center active:opacity-80"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
