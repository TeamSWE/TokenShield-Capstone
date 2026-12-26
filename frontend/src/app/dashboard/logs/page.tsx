"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Search, ShieldCheck, X } from "lucide-react";
import { useTokenShield } from "@/components/TokenShieldContext";
import { fetchRequestLogs, timeRangeToHours } from "@/lib/api";
import type { RequestLogItem } from "@/lib/types";

type OutcomeFilter = "all" | "hit" | "miss" | "loop" | "inject" | "failover";

const FILTER_PILLS: Array<{ id: OutcomeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "hit", label: "Cache Hits" },
  { id: "miss", label: "Cache Miss" },
  { id: "loop", label: "Loop Halted" },
  { id: "inject", label: "Injection Blocked" },
  { id: "failover", label: "Failover" },
];

function formatOutcomeBadge(row: RequestLogItem): { label: string; cls: string } {
  const reason = (row.blocked_reason ?? "").toLowerCase();
  if (reason.includes("loop")) {
    return { label: "LOOP", cls: "bg-error-container text-on-error-container" };
  }
  if (reason.includes("inject")) {
    return { label: "INJECT", cls: "bg-error-container text-on-error-container" };
  }
  if (row.blocked_reason) {
    return { label: "BLOCKED", cls: "bg-warning-container text-on-warning-container" };
  }
  if (row.cache_hit) {
    return {
      label: row.cache_tier === "exact" ? "HIT-T1" : "HIT-T2",
      cls: "bg-success-container text-on-success-container",
    };
  }
  if (row.provider_used === "fallback_provider") {
    return { label: "FAILOVER", cls: "bg-primary-container text-on-primary-container" };
  }
  return {
    label: "MISS",
    cls: "bg-surface-elevated text-on-surface-muted border border-border",
  };
}

export default function RequestLogsPage() {
  const { selectedProjectId, projectsLive, timeRange } = useTokenShield();

  const [logs, setLogs] = useState<RequestLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const hours = timeRangeToHours(timeRange);
    const projectFilter = projectsLive ? selectedProjectId : null;
    const res = await fetchRequestLogs(projectFilter, hours, outcomeFilter, searchQuery);
    setLogs(res.live ? res.data : []);
    if (res.live && res.data.length > 0) {
      setSelectedId((prev) =>
        prev && res.data.some((r) => r.id === prev) ? prev : res.data[0].id
      );
    } else {
      setSelectedId(null);
    }
    setLoading(false);
  }, [selectedProjectId, projectsLive, timeRange, outcomeFilter, searchQuery]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const selectedEntry = logs.find((r) => r.id === selectedId) ?? logs[0] ?? null;

  const handleExportCsv = () => {
    const headers = [
      "created_at",
      "request_id",
      "session_id",
      "model",
      "provider_used",
      "cache_tier",
      "similarity_score",
      "latency_ms",
      "cost_usd",
      "saved_usd",
      "blocked_reason",
      "status_code",
    ];
    const lines = [
      headers.join(","),
      ...logs.map((r) =>
        [
          r.created_at,
          r.request_id,
          r.session_id ?? "",
          r.model,
          r.provider_used,
          r.cache_tier,
          r.similarity_score ?? "",
          r.latency_ms,
          r.cost_usd.toFixed(6),
          r.saved_usd.toFixed(6),
          r.blocked_reason ?? "",
          r.status_code,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kella-audit-logs-${timeRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {/* 1. Filter Toolbar */}
      <section
        aria-label="Log Filters"
        className="bg-surface border border-border rounded-md p-3.5 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="log-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search request ID, session, model..."
              aria-label="Search logs"
              className="w-full h-11 md:h-9 pl-9 pr-3 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadLogs()}
              className="inline-flex items-center justify-center gap-1.5 h-11 md:h-9 px-3 rounded bg-canvas border border-border text-on-surface font-sans font-medium text-[13px] transition-colors hover:bg-surface-elevated"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              disabled={logs.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 h-11 md:h-9 px-3 rounded bg-canvas border border-border text-on-surface font-sans font-medium text-[13px] transition-colors hover:bg-surface-elevated disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1" role="group" aria-label="Outcome filters">
          {FILTER_PILLS.map((pill) => {
            const pressed = outcomeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={pressed}
                onClick={() => setOutcomeFilter(pill.id)}
                className={`px-3 py-1.5 rounded-full border font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                  pressed
                    ? "bg-primary-container border-primary text-on-primary-container"
                    : "bg-canvas border-border text-on-surface-muted hover:bg-surface-elevated hover:text-on-surface"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2 & 3. Live RequestLog Table + Right Inspector Drawer */}
      <div
        className={`grid grid-cols-1 ${
          inspectorOpen && selectedEntry ? "lg:grid-cols-[1fr_340px]" : ""
        } gap-gutter-md items-start min-w-0`}
      >
        <section
          aria-label="Audit Log Entries"
          className="w-full min-w-0 bg-surface border border-border rounded-md overflow-hidden"
        >
          {/* Mobile Hairline List (< md) */}
          <div className="md:hidden divide-y divide-border">
            {logs.length === 0 ? (
              <div className="px-4 py-10 text-center font-mono text-mono-sm text-on-surface-muted">
                {loading
                  ? "Loading live RequestLog entries from PostgreSQL..."
                  : "No RequestLog rows match the current filter."}
              </div>
            ) : (
              logs.map((row) => {
                const badge = formatOutcomeBadge(row);
                const isSelected = selectedEntry?.id === row.id && inspectorOpen;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(row.id);
                      setInspectorOpen(true);
                    }}
                    className={`w-full text-left px-4 py-3.5 flex flex-col gap-1.5 active:opacity-75 transition-colors ${
                      isSelected ? "bg-surface-elevated" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-mono-sm text-on-surface truncate">
                        {row.session_id || row.request_id}
                      </span>
                      <span className={`font-mono text-[11px] px-2 py-0.5 rounded-full shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-on-surface-muted tabular-nums">
                      <span className="truncate">{row.model} / {row.provider_used}</span>
                      <span className="shrink-0">
                        {Math.round(row.latency_ms)}ms /{" "}
                        <span className={row.saved_usd > 0 ? "text-success" : "text-on-surface"}>
                          {row.saved_usd > 0
                            ? `+$${row.saved_usd.toFixed(4)}`
                            : `$${row.cost_usd.toFixed(4)}`}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-elevated">
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Timestamp
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Request / Session
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Model
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Outcome
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted text-right whitespace-nowrap">
                  Sim
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted text-right whitespace-nowrap">
                  Latency
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted text-right whitespace-nowrap">
                  Cost / Saved
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Provider
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center font-mono text-mono-sm text-on-surface-muted"
                  >
                    {loading
                      ? "Loading live RequestLog entries from PostgreSQL..."
                      : "No RequestLog rows match the current filter."}
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const badge = formatOutcomeBadge(row);
                  const isSelected = selectedEntry?.id === row.id && inspectorOpen;
                  return (
                    <tr
                      key={row.id}
                      aria-selected={isSelected}
                      onClick={() => {
                        setSelectedId(row.id);
                        setInspectorOpen(true);
                      }}
                      className={`cursor-pointer transition-colors duration-state-change ${
                        isSelected ? "bg-surface-elevated" : "hover:bg-surface-elevated"
                      }`}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-mono-sm text-on-surface-muted tabular-nums">
                        {row.created_at.slice(11, 19)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-mono-sm text-on-surface">
                        {row.session_id || row.request_id.slice(0, 12)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-mono-sm text-on-surface-muted">
                        {row.model}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className={`font-mono text-mono-sm px-2 py-0.5 rounded-full ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono text-mono-sm tabular-nums text-success">
                        {row.similarity_score !== null ? row.similarity_score.toFixed(2) : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono text-mono-sm text-on-surface tabular-nums">
                        {row.latency_ms.toFixed(1)} ms
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap font-mono text-mono-sm tabular-nums text-success">
                        ${row.cost_usd.toFixed(4)} / +${row.saved_usd.toFixed(4)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-body text-body-sm text-on-surface-muted">
                        {row.provider_used}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </section>

        {inspectorOpen && selectedEntry && (
          <div
            className="fixed inset-0 z-50 lg:static bg-black/70 lg:bg-transparent backdrop-blur-sm lg:backdrop-blur-none flex items-end lg:block"
            onClick={() => setInspectorOpen(false)}
          >
            <aside
              aria-label="Selected Request Inspector"
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-surface border-t lg:border border-border rounded-t-2xl lg:rounded-md max-h-[88svh] lg:max-h-none overflow-y-auto overscroll-contain pb-safe lg:pb-4 p-4 flex flex-col gap-4"
            >
              <div className="lg:hidden w-10 h-1 rounded-full bg-border mx-auto" aria-hidden="true" />
            <header className="flex items-start justify-between gap-2 pb-3 border-b border-border">
              <div className="flex flex-col gap-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-mono-md text-on-surface truncate">
                    {selectedEntry.request_id}
                  </span>
                  <span
                    className={`font-mono text-mono-sm px-2 py-0.5 rounded-full ${
                      formatOutcomeBadge(selectedEntry).cls
                    }`}
                  >
                    {formatOutcomeBadge(selectedEntry).label}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                  {selectedEntry.created_at.slice(0, 19).replace("T", " ")} UTC /{" "}
                  {selectedEntry.latency_ms.toFixed(1)} ms
                </span>
              </div>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setInspectorOpen(false)}
                className="inline-flex items-center justify-center w-8 h-8 rounded bg-canvas border border-border text-on-surface-muted hover:bg-surface-elevated hover:text-on-surface transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div
              className={`px-3 py-2 rounded border border-border flex items-center gap-2 ${
                selectedEntry.blocked_reason
                  ? "bg-error-container text-on-error-container"
                  : "bg-success-container text-on-success-container"
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-mono text-mono-sm">
                {selectedEntry.blocked_reason
                  ? `BLOCKED: ${selectedEntry.blocked_reason}`
                  : `HTTP ${selectedEntry.status_code} / tier=${selectedEntry.cache_tier}`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-canvas border border-border rounded p-2.5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-muted">Cost USD</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  ${selectedEntry.cost_usd.toFixed(6)}
                </span>
              </div>
              <div className="bg-canvas border border-border rounded p-2.5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-muted">USD Saved</span>
                <span className="font-mono text-mono-sm text-success tabular-nums">
                  +${selectedEntry.saved_usd.toFixed(6)}
                </span>
              </div>
              <div className="bg-canvas border border-border rounded p-2.5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-muted">Prompt Tokens</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {selectedEntry.prompt_tokens} tok
                </span>
              </div>
              <div className="bg-canvas border border-border rounded p-2.5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-muted">
                  Completion Tokens
                </span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {selectedEntry.completion_tokens} tok
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm uppercase text-on-surface-muted">
                Telemetry Record JSON
              </span>
              <pre className="bg-canvas border border-border rounded p-3 font-mono text-mono-sm text-on-surface overflow-x-auto whitespace-pre-wrap">
                <code>{JSON.stringify(selectedEntry, null, 2)}</code>
              </pre>
            </div>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
