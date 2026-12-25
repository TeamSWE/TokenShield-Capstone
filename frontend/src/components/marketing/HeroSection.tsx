"use client";

import { useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { BookOpen } from "lucide-react";

export function HeroSection() {
  const prefersReduced = useReducedMotion();
  const [desktopFailed, setDesktopFailed] = useState(false);
  const [mobileFailed, setMobileFailed] = useState(false);

  const showFallback = Boolean(prefersReduced) || (desktopFailed && mobileFailed);

  return (
    <section id="how-it-works" className="relative border-b border-border/80">
      {/* Full-Screen Unobstructed Looping Video Frame */}
      <div className="relative z-10 w-full h-[78svh] sm:h-[100svh] min-h-[480px] overflow-hidden bg-[#09090B]">
        {!showFallback && (
          <div className="absolute inset-0 z-0 overflow-hidden bg-[#09090B]">
            {!desktopFailed && (
              <video
                src="/videos/hero-desktop.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                onError={() => setDesktopFailed(true)}
                aria-hidden="true"
                className="hidden md:block w-full h-full object-cover object-center pointer-events-none"
              />
            )}
            {!mobileFailed && (
              <video
                src="/videos/hero-mobile.mp4"
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                onError={() => setMobileFailed(true)}
                aria-hidden="true"
                className="block md:hidden w-full h-full object-cover object-center pointer-events-none"
              />
            )}
          </div>
        )}

        {/* Seamless bottom-edge fade into #09090B */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 z-10 bg-gradient-to-b from-transparent to-[#09090B]"
          aria-hidden="true"
        />
      </div>

      {/* Clean Hero Copy & CTAs Below the Video */}
      <div className="relative z-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 flex flex-col items-center text-center gap-6">
        <div className="space-y-4">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.08] text-on-surface">
            One line of code for{" "}
            <span className="bg-gradient-to-r from-primary via-cyan-400 to-success bg-clip-text text-transparent">
              full AI gateway control
            </span>
          </h1>
          <p className="font-body text-base sm:text-lg text-on-surface-muted max-w-2xl mx-auto leading-relaxed">
            Swap your base URL across OpenAI, Gemini, and Ollama to unlock intent-verified
            semantic caching, PII redaction, atomic rate limiting, and automatic model failover.
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
          <Link
            href="/signup"
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95 active:opacity-80 transition-opacity"
          >
            Get API Key
          </Link>
          <Link
            href="/docs"
            className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-surface border border-border text-on-surface font-label text-label-lg hover:bg-surface-elevated hover:border-primary/50 active:opacity-80 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Read the Docs</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
