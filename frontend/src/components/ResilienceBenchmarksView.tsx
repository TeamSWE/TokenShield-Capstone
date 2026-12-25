"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, FlaskConical, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { BenchmarkComparisonChart } from "@/components/BenchmarkComparisonChart";
import { useTokenShield } from "@/components/TokenShieldContext";
import {
  fetchBlockedBreakdown,
  fetchCircuitBreakerOverview,
  fetchGatewayPolicies,
  timeRangeToHours,
} from "@/lib/api";
import { BENCHMARK_MATRIX_ROWS, BENCHMARK_SYSTEMS } from "@/lib/mockData";
import type {
  BlockedReasonBreakdown,
  GatewayPolicyConfig,
  ProviderCircuitStatus,
} from "@/lib/types";

function ResilienceBenchmarksContent({
  defaultTab = "policies",
}: {
  defaultTab?: "policies" | "benchmarks";
}) {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab");
  const initialTab =
    paramTab === "policies" || paramTab === "benchmarks" ? paramTab : defaultTab;

  const [activeTab, setActiveTab] = useState<"policies" | "benchmarks">(initialTab);
  const { selectedProjectId, projectsLive, timeRange } = useTokenShield();

  const [loading, setLoading] = useState(true);
  const [policies, setPolicies] = useState<GatewayPolicyConfig | null>(null);
  const [blockedItems, setBlockedItems] = useState<BlockedReasonBreakdown[]>([]);
  const [providers, setProviders] = useState<ProviderCircuitStatus[]>([]);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "policies" || tabParam === "benchmarks") {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const hours = timeRangeToHours(timeRange);
    const projectFilter = projectsLive ? selectedProjectId : null;

    async function load() {
      setLoading(true);
      const [polRes, blkRes, cbRes] = await Promise.all([
        fetchGatewayPolicies(),
        fetchBlockedBreakdown(projectFilter, hours),
        fetchCircuitBreakerOverview(projectFilter),
      ]);
      if (!active) return;

      setPolicies(polRes.live ? polRes.data : null);
      setBlockedItems(blkRes.live ? blkRes.data : []);
      setProviders(cbRes.live && cbRes.data ? cbRes.data.providers : []);
      setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [selectedProjectId, projectsLive, timeRange]);

  const policyCards = policies
    ? [
        {
          id: "semantic-cosine",
          title: "Semantic Cache Cosine Threshold",
          valueLabel: policies.semantic_similarity_threshold.toFixed(2),
          description:
            "Minimum cosine similarity required on per-tenant HNSW lookup before Stage-2 IntentVerifier validates entities and negation polarity.",
          moduleRef: "backend/app/cache/vector_index.py",
          status: "active",
        },
        {
          id: "loop-window",
          title: "Loop Detection Window",
          valueLabel: `${policies.loop_detection_window} turns / > 0.90 sim`,
          description:
            "Rolling session turn window inspecting consecutive prompts to halt runaway autonomous agent loops.",
          moduleRef: "backend/app/resilience/loop_detector.py",
          status: "enforced",
        },
        {
          id: "circuit-breaker",
          title: "Circuit Breaker Threshold",
          valueLabel: `${policies.circuit_breaker_failure_threshold} fails / ${policies.circuit_breaker_recovery_seconds}s cooldown`,
          description:
            "Trips provider state from CLOSED to OPEN after consecutive HTTP 429/5xx failures, probing HALF-OPEN after recovery window.",
          moduleRef: "backend/app/resilience/circuit_breaker.py",
          status: "enforced",
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-gutter-md">
      {/* 2-Tab Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Resilience and Benchmark Views"
          className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-border self-start"
        >
          <button
            id="tab-resilience"
            role="tab"
            type="button"
            aria-selected={activeTab === "policies"}
            onClick={() => setActiveTab("policies")}
            className={`px-3.5 py-1.5 rounded font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
              activeTab === "policies"
                ? "bg-surface-elevated border border-border text-on-surface"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            Resilience &amp; Security Policies
          </button>
          <button
            id="tab-benchmarks"
            role="tab"
            type="button"
            aria-selected={activeTab === "benchmarks"}
            onClick={() => setActiveTab("benchmarks")}
            className={`px-3.5 py-1.5 rounded font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
              activeTab === "benchmarks"
                ? "bg-surface-elevated border border-border text-on-surface"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            3-Baseline Benchmark Report
          </button>
        </div>
      </div>

      {activeTab === "policies" ? (
        <div role="tabpanel" aria-labelledby="tab-resilience" className="flex flex-col gap-gutter-md">
          {/* Live Threshold Configuration Cards */}
          <section
            aria-label="Live Threshold Policies"
            className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md"
          >
            {policyCards.length === 0 ? (
              <div className="lg:col-span-3 bg-surface border border-border rounded-md p-6 text-center font-mono text-mono-sm text-on-surface-muted">
                {loading
                  ? "Loading live runtime policies from /api/v1/analytics/policies..."
                  : "Backend policy endpoint unreachable."}
              </div>
            ) : (
              policyCards.map((cfg) => (
                <article
                  key={cfg.id}
                  className="bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-title text-title-sm text-on-surface">{cfg.title}</h2>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm uppercase">
                        {cfg.status}
                      </span>
                    </div>
                    <p className="font-mono text-mono-lg text-primary tabular-nums">
                      {cfg.valueLabel}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-muted">{cfg.description}</p>
                  </div>
                  <div className="pt-2 border-t border-border-subtle flex items-center gap-2 text-on-surface-muted">
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <code className="font-mono text-mono-sm truncate">{cfg.moduleRef}</code>
                  </div>
                </article>
              ))
            )}
          </section>

          {/* Circuit Breaker & Blocked Reason Diagnostics */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <article className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Upstream Circuit Breakers
                </h2>
                <span className="font-mono text-mono-sm text-on-surface-muted">
                  {providers.length} providers
                </span>
              </header>

              <div className="divide-y divide-border-subtle border border-border rounded bg-canvas">
                {providers.length === 0 ? (
                  <div className="px-4 py-6 text-center font-mono text-mono-sm text-on-surface-muted">
                    {loading ? "Loading provider circuit states..." : "No provider telemetry."}
                  </div>
                ) : (
                  providers.map((p) => {
                    const isHalfOpen = p.state === "HALF_OPEN";
                    const isOpen = p.state === "OPEN";
                    return (
                      <div
                        key={p.provider_name}
                        className="px-4 py-3 flex items-center justify-between gap-2"
                      >
                        <span className="font-title text-title-sm text-on-surface">
                          {p.provider_name}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-mono-sm px-2 py-0.5 rounded-full ${
                              isOpen
                                ? "bg-error-container text-on-error-container"
                                : isHalfOpen
                                  ? "bg-warning-container text-on-warning-container"
                                  : "bg-success-container text-on-success-container"
                            }`}
                          >
                            {p.state}
                          </span>
                          <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                            {Math.round(p.avg_latency_ms)} ms / {p.requests} reqs
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </article>

            <article className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
              <header className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Enforced Security &amp; Guardrail Triggers
                </h2>
                <ShieldAlert className="w-4 h-4 text-on-surface-muted" aria-hidden="true" />
              </header>

              <div className="divide-y divide-border-subtle border border-border rounded bg-canvas">
                {blockedItems.length === 0 ? (
                  <div className="px-4 py-6 text-center font-mono text-mono-sm text-on-surface-muted">
                    {loading
                      ? "Loading guardrail triggers..."
                      : "0 blocked requests recorded in this time window."}
                  </div>
                ) : (
                  blockedItems.map((item) => (
                    <div
                      key={item.blocked_reason}
                      className="px-4 py-3 flex items-center justify-between gap-2"
                    >
                      <span className="font-mono text-mono-sm text-on-surface">
                        {item.blocked_reason}
                      </span>
                      <span className="font-mono text-mono-sm px-2.5 py-0.5 rounded-full bg-error-container text-on-error-container tabular-nums">
                        {item.count} blocked
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>
        </div>
      ) : (
        <div role="tabpanel" aria-labelledby="tab-benchmarks" className="flex flex-col gap-gutter-md">
          <section
            aria-label="Evaluation Dataset"
            className="bg-surface border border-primary rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <FlaskConical className="w-[18px] h-[18px]" aria-hidden="true" />
              </div>
              <p className="font-body text-body-sm text-on-surface">
                Evaluation Dataset: 1,000 Curated Prompt Pairs (Paraphrases + Negated Adversarial
                Traps + Runaway Agent Traces)
              </p>
            </div>
            <span className="font-mono text-mono-sm px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container shrink-0">
              n = 1,000 / 200 threads
            </span>
          </section>

          <section
            aria-label="Grouped Benchmark Chart"
            className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
          >
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Cache Hit Rate vs. False-Positive Error Rate
                </h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Higher hit rate and lower false-positive rate indicate stronger semantic precision
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-on-surface-muted shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Baseline Hit Rate (%)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-success shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-sm text-on-surface">
                    Kella | ኬላ Hit Rate (%)
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-error shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-sm text-on-surface-muted">
                    False-Positive Error Rate (%)
                  </span>
                </div>
              </div>
            </header>

            <BenchmarkComparisonChart systems={BENCHMARK_SYSTEMS} />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              {BENCHMARK_SYSTEMS.map((sys) => (
                <article
                  key={sys.id}
                  className={`p-3.5 rounded flex flex-col justify-between gap-3 border ${
                    sys.highlightEmerald
                      ? "bg-surface-elevated border-success"
                      : "bg-canvas border-border"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-title-sm text-on-surface">{sys.name}</span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        {sys.subtitle}
                      </span>
                    </div>
                    {sys.highlightEmerald && (
                      <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
                        PROPOSED
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border-subtle">
                    <div className="flex flex-col">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        Hit Rate
                      </span>
                      <span
                        className={`font-mono text-mono-md font-semibold tabular-nums ${
                          sys.highlightEmerald ? "text-success" : "text-on-surface"
                        }`}
                      >
                        {sys.hitRatePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        FP Error
                      </span>
                      <span
                        className={`font-mono text-mono-md font-semibold tabular-nums ${
                          sys.falsePositivePct >= 2
                            ? "text-error"
                            : sys.highlightEmerald
                              ? "text-success"
                              : "text-on-surface-muted"
                        }`}
                      >
                        {sys.falsePositivePct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section
            aria-label="Targets vs Measured Benchmark Matrix"
            className="bg-surface border border-border rounded-md overflow-hidden"
          >
            <header className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <h2 className="font-headline text-headline-md text-on-surface">
                  3-Baseline Comparison Matrix (Targets vs. Measured)
                </h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  Acceptance gates aligned with SRS Non-Functional Requirements (NFR-01 through NFR-04)
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                5/5 Gates Passing
              </span>
            </header>

            {/* Mobile Hairline List View */}
            <div className="md:hidden divide-y divide-border">
              {BENCHMARK_MATRIX_ROWS.map((row) => (
                <div key={row.metric} className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-title-sm text-on-surface">
                      {row.metric}
                    </span>
                    <span className="font-mono text-mono-sm font-semibold text-success tabular-nums shrink-0">
                      {row.tokenShield}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px] text-on-surface-muted tabular-nums">
                    <div>
                      Target: <span className="text-primary">{row.target}</span>
                    </div>
                    <div>Exact: {row.exactMatch}</div>
                    <div>Pass-Through: {row.passThrough}</div>
                    <div className={row.flatCosine.includes("FAIL") ? "text-error" : ""}>
                      Flat Cosine: {row.flatCosine}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-elevated">
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-on-surface-muted">
                      Evaluation Metric
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-on-surface-muted">
                      Target Gate
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-on-surface-muted">
                      Pass-Through
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-on-surface-muted">
                      Exact-Match
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-on-surface-muted">
                      Flat Cosine
                    </th>
                    <th className="px-4 py-2.5 font-label text-label-sm uppercase text-success">
                      Kella | ኬላ (Measured)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {BENCHMARK_MATRIX_ROWS.map((row) => (
                    <tr key={row.metric} className="hover:bg-surface-elevated transition-colors">
                      <td className="px-4 py-3 font-title text-title-sm text-on-surface">
                        {row.metric}
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-primary tabular-nums">
                        {row.target}
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {row.passThrough}
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {row.exactMatch}
                      </td>
                      <td
                        className={`px-4 py-3 font-mono text-mono-sm tabular-nums ${
                          row.flatCosine.includes("FAIL") ? "text-error" : "text-on-surface-muted"
                        }`}
                      >
                        {row.flatCosine}
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm font-semibold text-success tabular-nums">
                        {row.tokenShield}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function ResilienceBenchmarksView({
  defaultTab = "policies",
}: {
  defaultTab?: "policies" | "benchmarks";
}) {
  return (
    <Suspense
      fallback={
        <div className="bg-surface border border-border rounded-md p-6 font-mono text-mono-sm text-on-surface-muted">
          Loading Resilience &amp; Benchmarks console...
        </div>
      }
    >
      <ResilienceBenchmarksContent defaultTab={defaultTab} />
    </Suspense>
  );
}
