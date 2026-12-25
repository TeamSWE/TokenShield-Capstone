"use client";

import {
  Activity,
  Database,
  Gauge,
  RefreshCw,
  ServerCrash,
  ShieldCheck,
} from "lucide-react";

const FEATURES = [
  {
    title: "Two-Stage Intent-Verified Semantic Cache",
    badge: "< 2% FP Rate",
    badgeClass: "bg-success-container text-on-success-container",
    description:
      "Combines Tier-1 Redis SHA-256 exact lookup with per-tenant HNSW vector similarity and a Stage-2 negation and entity verifier so 'open' never matches 'close'.",
    icon: Database,
  },
  {
    title: "In-Flight Semantic Loop Circuit Breaker",
    badge: "<= 3 Iterations",
    badgeClass: "bg-error-container text-on-error-container",
    description:
      "Detects repetitive autonomous agent retries live using rolling session turn similarity (> 0.90) and terminates runaway loops cleanly.",
    icon: RefreshCw,
  },
  {
    title: "Atomic Token-Bucket Concurrency",
    badge: "0 Leaked Tokens",
    badgeClass: "bg-primary-container text-on-primary-container",
    description:
      "Single-roundtrip Redis Lua rate limiter verified lock-free with zero leaked capacity under 200 concurrent worker threads.",
    icon: Gauge,
  },
  {
    title: "Pre-Flight PII Redaction & Injection Shield",
    badge: "OWASP LLM01 / LLM06",
    badgeClass: "bg-warning-container text-on-warning-container",
    description:
      "Scrubs emails, API secrets, and phone or SSN patterns before egress while blocking instruction-override prompt injection attempts in under 3ms.",
    icon: ShieldCheck,
  },
  {
    title: "Multi-Provider Auto-Failover",
    badge: "Closed / Open / Half-Open",
    badgeClass: "bg-primary-container text-on-primary-container",
    description:
      "State-machine router across Gemini, local Ollama, OpenAI, and Mock LLM endpoints so HTTP 429 or 5xx outages do not drop user traffic.",
    icon: ServerCrash,
  },
  {
    title: "Live FinOps Telemetry",
    badge: "Per-Project Telemetry",
    badgeClass: "bg-success-container text-on-success-container",
    description:
      "Async PostgreSQL telemetry logs track net USD saved, tier hit ratios, p95 latency, Z-score cost anomalies, and monthly hard budget caps.",
    icon: Activity,
  },
];

export function BentoFeatures() {
  return (
    <section id="features" className="py-20 bg-transparent border-b border-border/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-headline text-3xl sm:text-4xl font-semibold tracking-tight text-on-surface">
            Built for Production AI
          </h2>
          <p className="font-body text-body-md text-on-surface-muted">
            Every request flows deterministically through seven isolated security, caching, and
            resilience stages with sub-millisecond middleware overhead.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-border">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <article
                key={feat.title}
                className="border-r border-b border-border bg-[#111114]/65 p-6 flex flex-col justify-between gap-4 hover:bg-surface-elevated/60 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    <h3 className="font-headline text-headline-md text-on-surface">{feat.title}</h3>
                  </div>
                  <span
                    className={`font-mono text-mono-sm px-2 py-0.5 rounded shrink-0 ${feat.badgeClass}`}
                  >
                    {feat.badge}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                  {feat.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
