"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AntigravityBackground } from "@/components/ui/AntigravityBackground";

interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="relative min-h-screen w-full grid grid-cols-1 md:grid-cols-[44%_56%] bg-[#09090B] text-on-surface overflow-x-hidden">
      {/* Top-left back link */}
      <div className="fixed top-4 left-4 sm:top-6 sm:left-6 z-30">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#091224]/75 backdrop-blur-md border border-white/15 font-label text-label-sm text-blue-100 hover:text-white hover:border-cyan-300/60 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* MOBILE FULL-WIDTH TOP BRAND HEADER (< md) */}
      <div className="relative md:hidden bg-gradient-to-b from-[#0A2B66] via-[#134EB4] to-[#1D6CE0] pt-16 pb-16 px-6 flex flex-col items-center justify-center text-center gap-3">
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
        <span className="font-headline text-2xl font-bold tracking-tight text-white">
          Kella <span className="text-amber-300 font-normal">|</span>{" "}
          <span className="text-cyan-300">ኬላ</span>
        </span>
        <p className="font-body text-xs text-blue-100/85 max-w-[270px]">
          Control every token before it costs you.
        </p>

        {/* Horizontal Layered Cloud/Wave Divider */}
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
            fill="#09090B"
          />
        </svg>
      </div>

      {/* DESKTOP FULL-HEIGHT LEFT BRAND PANEL (>= md) */}
      <aside className="hidden md:flex relative min-h-screen bg-gradient-to-br from-[#0A2B66] via-[#134EB4] to-[#1D6CE0] p-10 pr-20 flex-col items-center justify-between text-center">
        <span className="font-body text-sm font-medium tracking-wide text-blue-100/90 pt-8">
          Welcome to
        </span>

        <div className="flex flex-col items-center gap-5 my-auto max-w-xs">
          <div className="w-24 h-24 rounded-full bg-[#091224] border-2 border-cyan-300/60 shadow-[0_0_36px_rgba(34,211,238,0.35)] flex items-center justify-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/tokenshield-icon.png"
              alt="Kella | ኬላ"
              width={72}
              height={72}
              className="w-[70px] h-[70px] object-contain"
            />
          </div>

          <div className="space-y-3">
            <h2 className="font-headline text-3xl font-bold tracking-tight text-white">
              Kella <span className="text-amber-300 font-normal">|</span>{" "}
              <span className="text-cyan-300">ኬላ</span>
            </h2>
            <p className="font-body text-body-md text-blue-100/85 leading-relaxed">
              Control every token before it costs you. Intent-verified semantic caching, loop
              halting, and PII guardrails in one drop-in gateway.
            </p>
          </div>
        </div>

        <div className="font-mono text-[11px] tracking-wider uppercase text-blue-100/75 pb-2">
          Capstone SE-1-030 &nbsp;|&nbsp; Open-Source AI Gateway
        </div>

        {/* Vertical Layered Cloud/Wave Divider */}
        <svg
          viewBox="0 0 80 720"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute top-0 right-0 h-full w-20 pointer-events-none"
        >
          <path
            d="M36,0 C12,72 52,138 28,216 C8,284 50,352 26,430 C6,498 48,576 24,648 C14,680 26,704 32,720 L80,720 L80,0 Z"
            fill="#60A5FA"
            fillOpacity="0.28"
          />
          <path
            d="M48,0 C22,80 60,152 38,228 C18,298 58,366 36,442 C16,510 56,586 34,658 C24,688 36,706 42,720 L80,720 L80,0 Z"
            fill="#3B82F6"
            fillOpacity="0.35"
          />
          <path
            d="M60,0 C34,88 70,162 48,238 C30,308 68,376 48,452 C30,522 68,594 48,666 C38,692 50,708 56,720 L80,720 L80,0 Z"
            fill="#09090B"
          />
        </svg>
      </aside>

      {/* FULL-SCREEN RIGHT FORM AREA */}
      <main className="relative flex flex-col justify-center items-center px-6 py-10 sm:px-12 bg-[#09090B]">
        <AntigravityBackground intensity={0.5} className="md:left-[44%]" />

        <div className="relative z-10 w-full max-w-md flex flex-col gap-6">
          <header className="text-center md:text-left space-y-1.5">
            <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface">
              {title}
            </h1>
            {subtitle && (
              <p className="font-body text-body-sm text-on-surface-muted">{subtitle}</p>
            )}
          </header>

          {children}
        </div>
      </main>
    </div>
  );
}
