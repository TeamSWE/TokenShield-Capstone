"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { AntigravityBackground } from "@/components/ui/AntigravityBackground";

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-10 text-on-surface overflow-x-hidden">
      <AntigravityBackground intensity={0.75} />

      {/* Top-left subtle back link */}
      <div className="fixed top-4 left-4 sm:top-6 sm:left-6 z-20">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111114]/80 backdrop-blur-md border border-border font-label text-label-sm text-on-surface-muted hover:text-on-surface hover:border-primary/50 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* Centered Split Auth Card (Desktop horizontal split, Mobile vertical stacked) */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.99 }}
        animate={prefersReduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative z-10 w-full max-w-[420px] md:max-w-[900px] rounded-2xl overflow-hidden border border-border bg-[#111114]/90 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] grid grid-cols-1 md:grid-cols-[43%_57%]"
      >
        {/* MOBILE TOP BRAND HEADER (< md) with Horizontal Layered Cloud/Wave Divider */}
        <div className="relative md:hidden bg-gradient-to-b from-[#0C357A] via-[#134EB4] to-[#1D6CE0] pt-8 pb-14 px-6 flex flex-col items-center text-center gap-2.5">
          <span className="font-body text-xs tracking-wide text-blue-100/90">Welcome to</span>
          <div className="w-16 h-16 rounded-full bg-[#091224] border-2 border-cyan-300/60 shadow-[0_0_24px_rgba(34,211,238,0.3)] flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/tokenshield-icon.png"
              alt="Kella | ኬላ"
              width={48}
              height={48}
              className="w-12 h-12 object-contain"
            />
          </div>
          <span className="font-headline text-xl font-bold tracking-tight text-white">
            Kella <span className="text-amber-300 font-normal">|</span>{" "}
            <span className="text-cyan-300">ኬላ</span>
          </span>
          <p className="font-body text-xs text-blue-100/80 max-w-[260px]">
            Control every token before it costs you.
          </p>

          {/* Horizontal Layered Wave / Cloud Edge */}
          <svg
            viewBox="0 0 420 58"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute bottom-0 left-0 w-full h-12 pointer-events-none"
          >
            <path
              d="M0,26 C42,6 74,38 118,22 C160,8 194,40 242,20 C290,4 328,36 376,20 C396,13 410,18 420,24 L420,58 L0,58 Z"
              fill="#60A5FA"
              fillOpacity="0.28"
            />
            <path
              d="M0,34 C46,16 86,44 136,28 C184,14 220,44 272,26 C318,12 362,40 420,28 L420,58 L0,58 Z"
              fill="#3B82F6"
              fillOpacity="0.35"
            />
            <path
              d="M0,42 C48,26 92,48 144,34 C194,20 238,48 292,34 C342,22 380,44 420,36 L420,58 L0,58 Z"
              fill="#111114"
            />
          </svg>
        </div>

        {/* DESKTOP LEFT BRAND PANEL (>= md) with Vertical Layered Cloud/Wave Divider */}
        <aside className="hidden md:flex relative bg-gradient-to-br from-[#0B2E6B] via-[#1450B4] to-[#1E6FE5] p-8 pr-16 flex-col items-center justify-between text-center">
          <span className="font-body text-sm font-medium tracking-wide text-blue-100/90 pt-2">
            Welcome to
          </span>

          <div className="flex flex-col items-center gap-4 my-auto py-8">
            <div className="w-24 h-24 rounded-full bg-[#091224] border-2 border-cyan-300/60 shadow-[0_0_32px_rgba(34,211,238,0.32)] flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/tokenshield-icon.png"
                alt="Kella | ኬላ"
                width={72}
                height={72}
                className="w-[70px] h-[70px] object-contain"
              />
            </div>

            <div className="space-y-2">
              <h2 className="font-headline text-2xl font-bold tracking-tight text-white">
                Kella <span className="text-amber-300 font-normal">|</span>{" "}
                <span className="text-cyan-300">ኬላ</span>
              </h2>
              <p className="font-body text-body-sm text-blue-100/85 max-w-[230px] leading-relaxed">
                Intent-verified semantic caching, loop circuit breaking, and PII redaction in one
                drop-in AI gateway.
              </p>
            </div>
          </div>

          <div className="font-mono text-[10px] tracking-wider uppercase text-blue-100/75 pb-1">
            Capstone SE-1-030 &nbsp;|&nbsp; Open-Source
          </div>

          {/* Vertical Layered Wave / Cloud Edge */}
          <svg
            viewBox="0 0 72 560"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute top-0 right-0 h-full w-16 pointer-events-none"
          >
            <path
              d="M34,0 C12,56 48,108 26,168 C8,220 46,274 24,334 C6,388 44,448 22,504 C14,528 24,546 30,560 L72,560 L72,0 Z"
              fill="#60A5FA"
              fillOpacity="0.28"
            />
            <path
              d="M44,0 C20,62 56,118 34,178 C16,232 54,284 34,344 C16,396 52,456 32,512 C24,534 34,548 40,560 L72,560 L72,0 Z"
              fill="#3B82F6"
              fillOpacity="0.35"
            />
            <path
              d="M54,0 C32,68 64,126 44,186 C28,238 62,292 44,352 C28,406 62,462 44,518 C36,538 46,550 52,560 L72,560 L72,0 Z"
              fill="#111114"
            />
          </svg>
        </aside>

        {/* FORM PANEL (Mobile bottom & Desktop right) */}
        <main className="px-6 py-7 sm:px-9 sm:py-9 flex flex-col justify-center gap-5">
          <header className="text-center space-y-1">
            <h1 className="font-headline text-xl sm:text-2xl font-semibold text-on-surface">
              {title}
            </h1>
            {subtitle && (
              <p className="font-body text-body-sm text-on-surface-muted">{subtitle}</p>
            )}
          </header>

          {children}
        </main>
      </motion.div>
    </div>
  );
}
