"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CreditCard, PiggyBank, ShieldCheck, Timer, Zap } from "lucide-react";
import { SpendSavingsChart } from "@/components/SpendSavingsChart";
import { useTokenShield } from "@/components/TokenShieldContext";
import {
  fetchAnalyticsSummary,
  fetchAnalyticsTimeseries,
  fetchBlockedBreakdown,
  fetchCircuitBreakerOverview,
  fetchRecentEvents,
  timeRangeToHours,
} from "@/lib/api";
import type { SpendComparisonPoint } from "@/lib/mockData";
import type {
  AnalyticsSummary,
  BlockedReasonBreakdown,
  LiveHighValueEvent,
  ProviderCircuitStatus,
} from "@/lib/types";

const EMPTY_SUMMARY: AnalyticsSummary = {
  total_requests: 0,
  cache_hits: 0,
  cache_hit_rate: 0,
  total_tokens: 0,
  total_cost_usd: 0,
  total_saved_usd: 0,
  avg_latency_ms: 0,
  blocked_requests: 0,
};

export default function FinOpsOverviewPage() {
  const { selectedProjectId, timeRange, projectsLive } = useTokenShield();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AnalyticsSummary>(EMPTY_SUMMARY);
  const [spendSeries, setSpendSeries] = useState<SpendComparisonPoint[]>([]);
  const [blockedList, setBlockedList] = useState<BlockedReasonBreakdown[]>([]);
  const [circuitProviders, setCircuitProviders] = useState<ProviderCircuitStatus[]>([]);
  const [recentEvents, setRecentEvents] = useState<LiveHighValueEvent[]>([]);

  useEffect(() => {
    let active = true;
    const hours = timeRangeToHours(timeRange);
    const projectFilter = projectsLive ? selectedProjectId : null;

    async function load() {
      setLoading(true);
      const [sumRes, tsRes, blkRes, cbRes, evtRes] = await Promise.all([
        fetchAnalyticsSummary(projectFilter, hours),
        fetchAnalyticsTimeseries(projectFilter, timeRange),
        fetchBlockedBreakdown(projectFilter, hours),
        fetchCircuitBreakerOverview(projectFilter),
        fetchRecentEvents(projectFilter, 6),
      ]);

      if (!active) return;

      setSummary(sumRes.live && sumRes.data ? sumRes.data : EMPTY_SUMMARY);

      if (tsRes.live && tsRes.data.length > 0) {
        let runningActual = 0;
        let runningBaseline = 0;
        setSpendSeries(
          tsRes.data.map((pt) => {
            runningActual += pt.cost_usd;
            runningBaseline += pt.cost_usd + pt.saved_usd;
            return {
              timeLabel: pt.bucket_start.slice(11, 16) || pt.bucket_start.slice(5, 10),
              tokenshieldSpend: Number(runningActual.toFixed(4)),
              uncachedSpend: Number(runningBaseline.toFixed(4)),
            };
          })
        );
      } else {
        setSpendSeries([]);
      }

      setBlockedList(blkRes.live ? blkRes.data : []);
      setCircuitProviders(cbRes.live && cbRes.data ? cbRes.data.providers : []);
      setRecentEvents(evtRes.live ? evtRes.data : []);
      setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [selectedProjectId, timeRange, projectsLive]);

  const uncachedBaselineTotal = useMemo(
    () => summary.total_cost_usd + summary.total_saved_usd,
    [summary]
  );

  const savedPct = useMemo(() => {
    if (uncachedBaselineTotal <= 0) return 0;
    return (summary.total_saved_usd / uncachedBaselineTotal) * 100;
  }, [summary.total_saved_usd, uncachedBaselineTotal]);

  const hitRatePct = (summary.cache_hit_rate * 100).toFixed(1);

  const threatRows = useMemo(() => {
    const getCount = (needle: string) =>
      blockedList
        .filter((b) => b.blocked_reason.toLowerCase().includes(needle))
        .reduce((acc, b) => acc + b.count, 0);

    const loops = getCount("loop");
    const injections = getCount("inject");
    const rateLimits = getCount("rate");
    const budgets = getCount("budget");
    const total = Math.max(loops + injections + rateLimits + budgets, 1);

    return [
      {
        id: "loops",
        label: "Runaway Loops Halted",
        count: loops,
        pct: loops > 0 ? Math.min(100, Math.max(8, Math.round((loops / total) * 100))) : 0,
        barClass: "bg-error",
        textClass: "text-error",
      },
      {
        id: "injections",
        label: "Prompt Injections Blocked",
        count: injections,
        pct:
          injections > 0
            ? Math.min(100, Math.max(8, Math.round((injections / total) * 100)))
            : 0,
        barClass: "bg-error",
        textClass: "text-error",
      },
      {
        id: "rate-limits",
        label: "Rate Limit Rejections (429)",
        count: rateLimits,
        pct:
          rateLimits > 0
            ? Math.min(100, Math.max(8, Math.round((rateLimits / total) * 100)))
            : 0,
        barClass: "bg-warning",
        textClass: "text-warning",
      },
      {
        id: "budgets",
        label: "Budget Cap Blocks (402)",
        count: budgets,
        pct: budgets > 0 ? Math.min(100, Math.max(8, Math.round((budgets / total) * 100))) : 0,
        barClass: "bg-primary",
        textClass: "text-primary",
      },
    ];
  }, [blockedList]);

  return (
    <>
      {/* 1. Top KPI Row (4 equal-width cards) */}
      <section
        aria-label="Key FinOps Metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-gutter-md items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-3.5 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3 min-w-0">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-sm uppercase text-on-surface-muted">
              Total API Spend
            </h2>
            <CreditCard className="w-[18px] h-[18px] text-on-surface-muted" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              ${summary.total_cost_usd.toFixed(4)}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums shrink-0 whitespace-nowrap">
                ↓ {savedPct.toFixed(1)}%
              </span>
              <span className="font-body text-body-sm text-on-surface-muted">
                {summary.total_requests.toLocaleString()} requests ({timeRange})
              </span>
            </div>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-sm uppercase text-on-surface-muted">
              Net Savings (Semantic Cache)
            </h2>
            <PiggyBank className="w-[18px] h-[18px] text-success" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <p className="font-display text-display-lg-mobile lg:text-display-lg text-success tabular-nums">
                ${summary.total_saved_usd.toFixed(4)}
              </p>
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums">
                {savedPct.toFixed(1)}% saved
              </span>
            </div>
            <span className="font-body text-body-sm text-on-surface-muted">
              Avoided upstream token billing
            </span>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-sm uppercase text-on-surface-muted">
              Cache Hit Rate
            </h2>
            <Zap className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {hitRatePct}%
            </p>
            <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {summary.cache_hits.toLocaleString()} hits / {summary.total_requests.toLocaleString()} calls
            </p>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-label text-label-sm uppercase text-on-surface-muted">
              Avg Gateway Latency
            </h2>
            <Timer className="w-[18px] h-[18px] text-on-surface-muted" aria-hidden="true" />
          </header>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums">
              {Math.round(summary.avg_latency_ms)} ms
            </p>
            <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {summary.total_tokens.toLocaleString()} total tokens
            </p>
          </div>
        </article>
      </section>

      {/* 2. Main Chart Row (65% / 35% split) */}
      <section
        aria-label="Spend Savings and Threat Summary"
        className="grid grid-cols-1 lg:grid-cols-[65fr_35fr] gap-gutter-md items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md text-on-surface">
                Cumulative Spend: Kella | ኬላ vs. Uncached Baseline
              </h2>
              <p className="font-body text-body-sm text-on-surface-muted">
                Live {timeRange} cumulative spend from PostgreSQL request telemetry
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span
                  className="w-4 border-t-2 border-dashed border-on-surface-muted inline-block"
                  aria-hidden="true"
                />
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  Uncached (${uncachedBaselineTotal.toFixed(4)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-0.5 bg-success inline-block" aria-hidden="true" />
                <span className="font-mono text-mono-sm text-success tabular-nums">
                  Actual (${summary.total_cost_usd.toFixed(4)})
                </span>
              </div>
            </div>
          </header>

          {spendSeries.length > 0 ? (
            <SpendSavingsChart data={spendSeries} savedUsdTotal={summary.total_saved_usd} />
          ) : (
            <div className="w-full h-56 rounded bg-canvas border border-border-subtle flex flex-col items-center justify-center gap-2 px-4 text-center">
              <p className="font-mono text-mono-sm text-on-surface-muted">
                {loading
                  ? "Loading live telemetry..."
                  : "No requests logged in this time window yet."}
              </p>
              {!loading && (
                <Link
                  href="/dashboard/playground"
                  className="font-label text-label-sm text-primary hover:underline"
                >
                  Send a test request in Live Playground
                </Link>
              )}
            </div>
          )}
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">
              Threat &amp; Resilience Summary
            </h2>
            <ShieldCheck className="w-[18px] h-[18px] text-on-surface-muted" aria-hidden="true" />
          </header>

          <div className="flex flex-col gap-4 flex-1 justify-center">
            {threatRows.map((item) => (
              <Link
                key={item.id}
                href="/dashboard/resilience"
                className="group flex flex-col gap-1.5 p-2.5 -mx-2.5 rounded hover:bg-surface-elevated transition-colors duration-state-change"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-title text-title-sm text-on-surface">{item.label}</span>
                  <span
                    className={`font-mono text-mono-md font-semibold tabular-nums group-hover:underline ${item.textClass}`}
                  >
                    {item.count}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-canvas overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${item.barClass}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </article>
      </section>

      {/* 3. Bottom Row (50% / 50% split) */}
      <section
        aria-label="Circuit Breakers and Recent Events"
        className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">
              Provider Circuit Breaker Status
            </h2>
            <span className="font-mono text-mono-sm text-on-surface-muted">
              {circuitProviders.length} configured
            </span>
          </header>

          <div className="divide-y divide-border-subtle border border-border rounded bg-canvas">
            {circuitProviders.length === 0 ? (
              <div className="px-4 py-6 text-center font-mono text-mono-sm text-on-surface-muted">
                {loading ? "Loading provider status..." : "No provider telemetry available."}
              </div>
            ) : (
              circuitProviders.map((prov) => {
                const isHalfOpen = prov.state === "HALF_OPEN";
                const isOpen = prov.state === "OPEN";
                return (
                  <div
                    key={prov.provider_name}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-surface-elevated transition-colors duration-state-change"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          isOpen ? "bg-error" : isHalfOpen ? "bg-warning" : "bg-success"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-title text-title-sm text-on-surface">
                        {prov.provider_name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`font-mono text-mono-sm px-2 py-0.5 rounded-full ${
                          isOpen
                            ? "bg-error-container text-on-error-container"
                            : isHalfOpen
                              ? "bg-warning-container text-on-warning-container"
                              : "bg-success-container text-on-success-container"
                        }`}
                      >
                        {prov.state}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {Math.round(prov.avg_latency_ms)}ms avg / {prov.requests} reqs
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-on-surface">
              Recent High-Value Events
            </h2>
            <Link
              href="/dashboard/logs"
              className="font-label text-label-lg text-primary hover:underline"
            >
              View all logs
            </Link>
          </header>

          <ul className="divide-y divide-border-subtle border border-border rounded bg-canvas">
            {recentEvents.length === 0 ? (
              <li className="px-4 py-6 text-center font-mono text-mono-sm text-on-surface-muted">
                {loading ? "Loading recent events..." : "No gateway events recorded yet."}
              </li>
            ) : (
              recentEvents.map((evt) => {
                const dotColor =
                  evt.severity === "error"
                    ? "bg-error"
                    : evt.severity === "success"
                      ? "bg-success"
                      : evt.severity === "warning"
                        ? "bg-warning"
                        : "bg-primary";
                return (
                  <li
                    key={evt.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-elevated transition-colors duration-state-change"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`}
                        aria-hidden="true"
                      />
                      <span className="font-body text-body-sm text-on-surface truncate">
                        {evt.message}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0">
                      {evt.created_at.slice(11, 19)} UTC
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </article>
      </section>
    </>
  );
}
