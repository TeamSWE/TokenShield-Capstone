"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
      {/* 1. Top KPI Row (4 equal-width cards, 3 clean elements max per card) */}
      <section
        aria-label="Key FinOps Metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
          <h2 className="type-label">Total API Spend</h2>
          <div className="flex flex-col gap-1 min-w-0">
            <p className="type-kpi text-on-surface truncate">
              ${summary.total_cost_usd.toFixed(4)}
            </p>
            <span className="type-mono-value text-on-surface-muted truncate">
              {summary.total_requests.toLocaleString()} reqs ({timeRange})
            </span>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
          <h2 className="type-label">Net Savings</h2>
          <div className="flex flex-col gap-1 min-w-0">
            <p className="type-kpi text-success truncate">
              ${summary.total_saved_usd.toFixed(4)}
            </p>
            <span className="type-mono-value text-success truncate">
              {savedPct.toFixed(1)}% vs uncached
            </span>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
          <h2 className="type-label">Cache Hit Rate</h2>
          <div className="flex flex-col gap-1 min-w-0">
            <p className="type-kpi text-on-surface truncate">{hitRatePct}%</p>
            <span className="type-mono-value text-on-surface-muted truncate">
              {summary.cache_hits.toLocaleString()} / {summary.total_requests.toLocaleString()} hits
            </span>
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
          <h2 className="type-label">Avg Latency</h2>
          <div className="flex flex-col gap-1 min-w-0">
            <p className="type-kpi text-on-surface truncate">
              {Math.round(summary.avg_latency_ms)} ms
            </p>
            <span className="type-mono-value text-on-surface-muted truncate">
              {summary.total_tokens.toLocaleString()} tokens
            </span>
          </div>
        </article>
      </section>

      {/* 2. Main Chart Row (65% / 35% split) */}
      <section
        aria-label="Spend Savings and Threat Summary"
        className="grid grid-cols-1 lg:grid-cols-[65fr_35fr] gap-4 items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-4">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="type-section-title">Cumulative Spend</h2>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span
                  className="w-4 border-t-2 border-dashed border-on-surface-muted inline-block"
                  aria-hidden="true"
                />
                <span className="type-mono-value text-on-surface-muted">
                  Uncached (${uncachedBaselineTotal.toFixed(4)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-0.5 bg-success inline-block" aria-hidden="true" />
                <span className="type-mono-value text-success">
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

        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <h2 className="type-section-title">Threat &amp; Resilience</h2>
            <Link
              href="/dashboard/resilience"
              className="type-label text-primary hover:underline"
            >
              Policies
            </Link>
          </header>

          <div className="flex flex-col gap-3.5 flex-1 justify-center">
            {threatRows.map((item) => (
              <Link
                key={item.id}
                href="/dashboard/resilience"
                className="group flex flex-col gap-1.5 py-1 rounded hover:opacity-90 transition-opacity"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-sm text-on-surface">{item.label}</span>
                  <span className={`type-mono-value font-medium ${item.textClass}`}>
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
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
      >
        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="type-section-title">Provider Circuit Breakers</h2>
            <span className="type-mono-value text-on-surface-muted">
              {circuitProviders.length} active
            </span>
          </header>

          <div className="divide-y divide-white/8">
            {circuitProviders.length === 0 ? (
              <div className="py-6 text-center type-mono-value text-on-surface-muted">
                {loading ? "Loading provider status..." : "No provider telemetry available."}
              </div>
            ) : (
              circuitProviders.map((prov) => {
                const isHalfOpen = prov.state === "HALF_OPEN";
                const isOpen = prov.state === "OPEN";
                return (
                  <div
                    key={prov.provider_name}
                    className="py-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-sans font-medium text-sm text-on-surface">
                      {prov.provider_name}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`type-mono-value px-2 py-0.5 rounded-full ${
                          isOpen
                            ? "bg-error-container text-on-error-container"
                            : isHalfOpen
                              ? "bg-warning-container text-on-warning-container"
                              : "bg-success-container text-on-success-container"
                        }`}
                      >
                        {prov.state}
                      </span>
                      <span className="type-mono-value text-on-surface-muted">
                        {Math.round(prov.avg_latency_ms)} ms / {prov.requests} reqs
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>

        <article className="h-full bg-surface border border-border rounded-md p-4 sm:p-5 flex flex-col gap-3">
          <header className="flex items-center justify-between gap-2">
            <h2 className="type-section-title">Recent Events</h2>
            <Link
              href="/dashboard/logs"
              className="type-label text-primary hover:underline"
            >
              View logs
            </Link>
          </header>

          <ul className="divide-y divide-white/8">
            {recentEvents.length === 0 ? (
              <li className="py-6 text-center type-mono-value text-on-surface-muted">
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
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`}
                        aria-hidden="true"
                      />
                      <span className="font-sans text-xs sm:text-sm text-on-surface truncate">
                        {evt.message}
                      </span>
                    </div>
                    <span className="type-mono-value text-on-surface-muted shrink-0">
                      {evt.created_at.slice(11, 19)}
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
