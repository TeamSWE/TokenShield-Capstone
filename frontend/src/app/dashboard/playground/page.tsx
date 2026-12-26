"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, FastForward, Loader2, Minus, Play, Zap } from "lucide-react";
import { useTokenShield } from "@/components/TokenShieldContext";
import { fetchPlaygroundStatus, sendPlaygroundCompletion } from "@/lib/api";
import { PLAYGROUND_SCENARIOS } from "@/lib/mockData";
import type {
  ChatCompletionResponsePayload,
  PlaygroundScenario,
  PlaygroundStatusResponse,
} from "@/lib/types";

function HighlightedText({ text, highlight, tone }: { text: string; highlight?: string; tone: "success" | "error" | "warning" }) {
  if (!highlight || !text.includes(highlight)) {
    return <span>{text}</span>;
  }
  const idx = text.indexOf(highlight);
  const before = text.slice(0, idx);
  const after = text.slice(idx + highlight.length);
  const pillClass =
    tone === "success"
      ? "bg-success-container text-on-success-container"
      : tone === "warning"
        ? "bg-warning-container text-on-warning-container"
        : "bg-error-container text-on-error-container";

  return (
    <span>
      {before}
      <span className={`px-1 rounded-sm ${pillClass}`}>{highlight}</span>
      {after}
    </span>
  );
}

export default function LivePlaygroundPage() {
  const { selectedProject, lastIssuedKey } = useTokenShield();

  const [selectedScenarioId, setSelectedScenarioId] =
    useState<PlaygroundScenario["id"]>("paraphrase");
  const activeScenario =
    PLAYGROUND_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? PLAYGROUND_SCENARIOS[1];

  const [prompt, setPrompt] = useState<string>(activeScenario.prompt);
  const [model, setModel] = useState<string>("gpt-4o-mini");
  const [preferredProvider, setPreferredProvider] = useState<string>("auto");
  const [simThreshold, setSimThreshold] = useState<number>(0.88);
  const [apiKeyInput, setApiKeyInput] = useState<string>(lastIssuedKey?.plaintext_key ?? "");
  const [sessionId, setSessionId] = useState<string>("s-playground-demo");

  const [intentVerifierEnabled, setIntentVerifierEnabled] = useState(true);
  const [piiRedactorEnabled, setPiiRedactorEnabled] = useState(true);
  const [loopBreakerEnabled, setLoopBreakerEnabled] = useState(true);

  const [activeTab, setActiveTab] = useState<"completion" | "json">("completion");
  const [sending, setSending] = useState(false);
  const [liveResult, setLiveResult] = useState<ChatCompletionResponsePayload | null>(null);
  const [liveError, setLiveError] = useState<{ status: number; detail: string } | null>(null);
  const [playgroundStatus, setPlaygroundStatus] = useState<PlaygroundStatusResponse | null>(null);
  const [mobilePane, setMobilePane] = useState<"compose" | "pipeline" | "response">("compose");
  const [traceAnimating, setTraceAnimating] = useState(false);
  const [activeTraceStep, setActiveTraceStep] = useState<number>(-1);
  const traceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const traceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (traceIntervalRef.current) clearInterval(traceIntervalRef.current);
      if (traceTimeoutRef.current) clearTimeout(traceTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      if (!selectedProject?.id) {
        setPlaygroundStatus(null);
        return;
      }
      const res = await fetchPlaygroundStatus(selectedProject.id);
      if (active && res.live && res.data) {
        setPlaygroundStatus(res.data);
      }
    }
    void loadStatus();
    return () => {
      active = false;
    };
  }, [selectedProject?.id]);

  const handleSelectScenario = (scenario: PlaygroundScenario) => {
    setSelectedScenarioId(scenario.id);
    setPrompt(scenario.prompt);
    setLiveResult(null);
    setLiveError(null);
  };

  const handleSend = async () => {
    if (!prompt.trim()) return;
    if (traceIntervalRef.current) clearInterval(traceIntervalRef.current);
    if (traceTimeoutRef.current) clearTimeout(traceTimeoutRef.current);

    setSending(true);
    setLiveError(null);
    setMobilePane("pipeline");
    setTraceAnimating(true);
    setActiveTraceStep(0);

    traceIntervalRef.current = setInterval(() => {
      setActiveTraceStep((prev) => (prev < 6 ? prev + 1 : prev));
    }, 140);

    const extraHeaders: Record<string, string> = {
      "X-Playground-Mode": "true",
    };
    if (selectedProject?.id) {
      extraHeaders["X-Project-Id"] = selectedProject.id;
    }
    const isFaultPreset = selectedScenarioId === "failover" || selectedScenarioId === "loop";
    if (selectedScenarioId === "failover") {
      extraHeaders["X-Mock-Mode"] = "rate_limit";
    }
    if (isFaultPreset) {
      // Fault-injection presets route to mock simulator so they never burn real Gemini quota
      extraHeaders["X-Preferred-Provider"] = "mock";
    } else if (preferredProvider !== "auto") {
      extraHeaders["X-Preferred-Provider"] = preferredProvider;
    }

    const res = await sendPlaygroundCompletion(
      {
        model,
        messages: [{ role: "user", content: prompt.trim() }],
        temperature: 0.2,
        session_id: sessionId || undefined,
      },
      apiKeyInput,
      extraHeaders
    );

    if (traceIntervalRef.current) {
      clearInterval(traceIntervalRef.current);
      traceIntervalRef.current = null;
    }
    setSending(false);

    if (res.ok && res.data) {
      setLiveResult(res.data);
    } else if (res.status >= 400) {
      setLiveResult(null);
      setLiveError({
        status: res.status,
        detail:
          typeof res.errorDetail === "string"
            ? res.errorDetail
            : JSON.stringify(res.errorDetail, null, 2),
      });
    } else {
      setLiveResult(null);
      setLiveError({
        status: 0,
        detail:
          typeof res.errorDetail === "string"
            ? res.errorDetail
            : `Gateway API unreachable on ${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}`,
      });
    }

    setActiveTraceStep(7);
    traceTimeoutRef.current = setTimeout(() => {
      setTraceAnimating(false);
      setActiveTraceStep(-1);
      setMobilePane("response");
    }, 380);
  };

  const badgeTone = liveError
    ? "error"
    : liveResult
      ? liveResult.tokenshield_meta.cache_hit
        ? "success"
        : "primary"
      : activeScenario.badgeTone;

  const badgeStyles =
    badgeTone === "success"
      ? { wrap: "bg-success-container text-on-success-container", dot: "bg-success" }
      : badgeTone === "warning"
        ? { wrap: "bg-warning-container text-on-warning-container", dot: "bg-warning" }
        : badgeTone === "error"
          ? { wrap: "bg-error-container text-on-error-container", dot: "bg-error" }
          : { wrap: "bg-primary-container text-on-primary-container", dot: "bg-primary" };

  const badgeLabel = liveError
    ? `BLOCKED / HTTP ${liveError.status}`
    : liveResult
      ? `${liveResult.tokenshield_meta.cache_hit ? `CACHE HIT (${liveResult.tokenshield_meta.cache_tier.toUpperCase()})` : `LIVE ${liveResult.tokenshield_meta.provider_used.toUpperCase()}`} / ${liveResult.tokenshield_meta.latency_ms.toFixed(1)}ms / $${liveResult.tokenshield_meta.cost_usd.toFixed(4)}`
      : activeScenario.badgeText;

  const displayedReqId = liveResult ? liveResult.id : activeScenario.requestId;
  const displayedTokens = liveResult ? liveResult.usage.total_tokens : activeScenario.tokenCount;

  const diffTone =
    activeScenario.badgeTone === "success"
      ? "success"
      : activeScenario.badgeTone === "warning"
        ? "warning"
        : "error";

  const jsonPayloadString = liveResult
    ? JSON.stringify(liveResult, null, 2)
    : JSON.stringify(
        {
          id: `chatcmpl-ts-${activeScenario.requestId}`,
          model,
          similarity_threshold: simThreshold,
          guardrails: {
            intent_verifier: intentVerifierEnabled,
            pii_redactor: piiRedactorEnabled,
            loop_breaker: loopBreakerEnabled,
          },
          tokenshield_meta: activeScenario.rawMeta,
        },
        null,
        2
      );

  const traceSteps = liveResult
    ? [
        { step: "1. Auth (SHA-256 Key Check)", status: "pass" as const, detail: "Verified" },
        { step: "2. PII Redactor & Injection Guard", status: "pass" as const, detail: "Inspected" },
        { step: "3. Atomic Token-Bucket Limiter", status: "pass" as const, detail: "Allowed" },
        { step: "4. Semantic Loop Detector", status: "pass" as const, detail: "Clear" },
        {
          step: "5. Tier-1 Exact Cache",
          status:
            liveResult.tokenshield_meta.cache_tier === "exact"
              ? ("hit" as const)
              : ("miss" as const),
          detail: liveResult.tokenshield_meta.cache_tier === "exact" ? "HIT" : "MISS",
        },
        {
          step: "6. Tier-2 HNSW Vector + Intent Verifier",
          status:
            liveResult.tokenshield_meta.cache_tier === "semantic"
              ? ("hit" as const)
              : ("miss" as const),
          detail:
            liveResult.tokenshield_meta.cache_tier === "semantic"
              ? `HIT (sim: ${(liveResult.tokenshield_meta.similarity_score ?? 0).toFixed(2)})`
              : "MISS",
        },
        {
          step: "7. Circuit Breaker & Provider Router",
          status: liveResult.tokenshield_meta.cache_hit ? ("skip" as const) : ("pass" as const),
          detail: liveResult.tokenshield_meta.cache_hit
            ? "SKIPPED"
            : liveResult.tokenshield_meta.provider_used,
        },
        {
          step: "8. Async Telemetry Log",
          status: "pass" as const,
          detail: `${liveResult.tokenshield_meta.latency_ms.toFixed(1)} ms total`,
        },
      ]
    : activeScenario.steps;

  return (
    <div className="flex flex-col gap-3">
      {/* Mobile Segmented Control */}
      <div
        role="tablist"
        aria-label="Playground Panes"
        className="lg:hidden grid grid-cols-3 p-1 rounded-md bg-surface border border-border"
      >
        {(
          [
            { id: "compose", label: "Compose" },
            { id: "pipeline", label: "Pipeline" },
            { id: "response", label: "Response" },
          ] as const
        ).map((tab) => {
          const active = mobilePane === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobilePane(tab.id)}
              className={`min-h-[38px] rounded font-label text-label-sm transition-colors ${
                active
                  ? "bg-surface-elevated text-on-surface border border-border"
                  : "text-on-surface-muted border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.25fr)] gap-4 items-start">
        {/* 1. Left Control Panel (30% width) */}
        <section
          aria-label="Simulation Controls"
          className={`bg-surface border border-border rounded-md p-4 flex-col justify-between gap-4 ${
            mobilePane === "compose" ? "flex" : "hidden lg:flex"
          }`}
        >
        <div className="flex flex-col gap-4">
          {/* Active Key Source Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-canvas border border-border">
            {playgroundStatus?.active_source === "byok" ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-success">
                <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-hidden="true" />
                Active Source: BYOK Vault Key
              </span>
            ) : playgroundStatus?.active_source === "env_demo" ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-primary">
                  <span className="w-2 h-2 rounded-full bg-primary shrink-0" aria-hidden="true" />
                  Active Source: Server Demo Key (
                  {playgroundStatus.default_provider.charAt(0).toUpperCase() +
                    playgroundStatus.default_provider.slice(1)}
                  )
                </span>
                <Link
                  href="/dashboard/keys"
                  className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                >
                  Add your own key
                </Link>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-warning">
                  <span className="w-2 h-2 rounded-full bg-warning shrink-0" aria-hidden="true" />
                  Active Source: Mock Simulator (No Live Key Set)
                </span>
                <Link
                  href="/dashboard/keys"
                  className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                >
                  Add your own key
                </Link>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <span className="type-label">Scenario</span>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1" role="group" aria-label="Simulation Scenarios">
              {PLAYGROUND_SCENARIOS.map((sc) => {
                const pressed = sc.id === selectedScenarioId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => handleSelectScenario(sc)}
                    className={`px-2.5 py-1.5 rounded border font-body text-body-sm whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      pressed
                        ? "bg-primary-container border-primary text-on-primary-container"
                        : "bg-canvas border-border text-on-surface-muted hover:bg-surface-elevated hover:text-on-surface"
                    }`}
                  >
                    {sc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 pt-2 border-t border-border-subtle">
            <label htmlFor="model-select" className="type-label">
              Target Model
            </label>
            <select
              id="model-select"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full h-11 md:h-9 rounded bg-canvas border border-border px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="gpt-4o-mini">gpt-4o-mini</option>
              <option value="gpt-4o">gpt-4o</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              <option value="llama3">llama3</option>
              <option value="mock-gpt">mock-gpt</option>
            </select>
          </div>

          <details className="group pt-2 border-t border-border-subtle">
            <summary className="cursor-pointer list-none flex items-center justify-between py-1 type-label text-on-surface-muted hover:text-on-surface select-none">
              <span>Advanced</span>
              <span className="font-mono text-[11px] group-open:hidden">Show</span>
              <span className="font-mono text-[11px] hidden group-open:inline">Hide</span>
            </summary>

            <div className="flex flex-col gap-3 pt-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="playground-api-key" className="type-label">
                  Bearer Key ({selectedProject?.name ?? "Workspace"})
                </label>
                <input
                  id="playground-api-key"
                  type="text"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="ts_live_... (optional)"
                  className="w-full h-11 md:h-9 rounded bg-canvas border border-border px-3 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-disabled focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="provider-select" className="type-label">
                    Preferred Provider
                  </label>
                  <select
                    id="provider-select"
                    value={preferredProvider}
                    onChange={(e) => setPreferredProvider(e.target.value)}
                    className="w-full h-11 md:h-9 rounded bg-canvas border border-border px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="auto">Auto (Failover Chain)</option>
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Gemini</option>
                    <option value="ollama">Ollama</option>
                    <option value="mock">Mock LLM</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="session-id-input" className="type-label">
                    Session ID
                  </label>
                  <input
                    id="session-id-input"
                    type="text"
                    value={sessionId}
                    onChange={(e) => setSessionId(e.target.value)}
                    className="w-full h-11 md:h-9 rounded bg-canvas border border-border px-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="sim-slider" className="type-label">
                    Semantic Threshold
                  </label>
                  <span className="type-mono-value text-primary">{simThreshold.toFixed(2)}</span>
                </div>
                <input
                  id="sim-slider"
                  type="range"
                  min="0.75"
                  max="0.98"
                  step="0.01"
                  value={simThreshold}
                  onChange={(e) => setSimThreshold(Number(e.target.value))}
                  className="w-full accent-primary bg-canvas cursor-pointer"
                />
              </div>

              <div className="flex flex-col gap-1.5 pt-1">
                <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                  <span className="font-sans text-xs text-on-surface">Stage-2 Intent Verifier</span>
                  <input
                    type="checkbox"
                    checked={intentVerifierEnabled}
                    onChange={(e) => setIntentVerifierEnabled(e.target.checked)}
                    className="rounded border-border bg-canvas text-primary focus:ring-primary"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                  <span className="font-sans text-xs text-on-surface">PII Redactor</span>
                  <input
                    type="checkbox"
                    checked={piiRedactorEnabled}
                    onChange={(e) => setPiiRedactorEnabled(e.target.checked)}
                    className="rounded border-border bg-canvas text-primary focus:ring-primary"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                  <span className="font-sans text-xs text-on-surface">Loop Circuit Breaker</span>
                  <input
                    type="checkbox"
                    checked={loopBreakerEnabled}
                    onChange={(e) => setLoopBreakerEnabled(e.target.checked)}
                    className="rounded border-border bg-canvas text-primary focus:ring-primary"
                  />
                </label>
              </div>
            </div>
          </details>
        </div>

        <div className="flex flex-col gap-2.5 pt-2 border-t border-border-subtle">
          <label htmlFor="prompt-input" className="type-label">
            Prompt
          </label>
          <textarea
            id="prompt-input"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full rounded bg-canvas border border-border p-3 font-mono text-mono-sm text-on-surface placeholder:text-on-surface-disabled focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary resize-none"
          />

          <button
            type="button"
            disabled={sending}
            onClick={handleSend}
            className="w-full h-11 md:h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded bg-primary text-on-primary font-sans font-medium text-[13px] whitespace-nowrap transition-colors duration-state-change ease-state-change hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{sending ? "Dispatching..." : "Send"}</span>
          </button>
        </div>
      </section>

      {/* 2. Center Middleware Pipeline Trace */}
      <section
        aria-label="Middleware Pipeline Trace"
        className={`bg-surface border border-border rounded-md p-4 flex-col gap-4 min-w-0 ${
          mobilePane === "pipeline" ? "flex" : "hidden lg:flex"
        }`}
      >
        <header className="flex items-center justify-between gap-2 pb-3 border-b border-border">
          <h2 className="type-section-title">Middleware Pipeline</h2>
          <span
            className={`type-mono-value ${
              traceAnimating ? "text-primary" : "text-success"
            }`}
          >
            {traceAnimating
              ? `Stage ${Math.min(activeTraceStep + 1, traceSteps.length)}/${traceSteps.length}`
              : liveResult
                ? `${liveResult.tokenshield_meta.latency_ms.toFixed(1)} ms`
                : `${activeScenario.rawMeta.latency_ms.toFixed(1)} ms`}
          </span>
        </header>

        <ol className="flex flex-col flex-1 justify-between">
          {traceSteps.map((s, index) => {
            const isLast = index === traceSteps.length - 1;
            const isRunningStep = traceAnimating && index === activeTraceStep;
            const isDoneInTrace = traceAnimating && index < activeTraceStep;
            const isPendingInTrace = traceAnimating && index > activeTraceStep;

            const badgeStyle = isRunningStep
              ? "bg-primary-container text-primary border-primary"
              : isDoneInTrace
                ? "bg-primary-container/60 text-primary border-primary/50"
                : isPendingInTrace
                  ? "bg-canvas text-on-surface-disabled border-border"
                  : s.status === "pass" || s.status === "hit"
                    ? "bg-success-container text-success border-border"
                    : s.status === "warn"
                      ? "bg-warning-container text-warning border-border"
                      : s.status === "block"
                        ? "bg-error-container text-error border-border"
                        : "bg-surface-elevated text-on-surface-muted border-border";

            return (
              <li
                key={s.step}
                className={`relative flex items-start gap-3 transition-all duration-200 ${
                  isLast ? "" : "pb-4"
                } ${isRunningStep ? "bg-surface-elevated/80 rounded-md px-2 py-1.5 -mx-2" : ""} ${
                  isPendingInTrace ? "opacity-45" : "opacity-100"
                }`}
              >
                {!isLast && (
                  <span
                    className={`absolute left-3 top-6 bottom-0 w-px transition-colors duration-200 ${
                      isDoneInTrace || isRunningStep ? "bg-primary" : "bg-border"
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 z-10 transition-colors duration-200 ${badgeStyle}`}
                >
                  {isRunningStep ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : isDoneInTrace ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : isPendingInTrace ? (
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : s.status === "hit" ? (
                    <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : s.status === "skip" ? (
                    <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : s.status === "miss" ? (
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : s.status === "warn" || s.status === "block" ? (
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
                <div className="flex-1 min-w-0 flex items-center justify-between gap-2 pt-0.5">
                  <span
                    className={`font-sans text-xs sm:text-[13px] transition-colors duration-200 ${
                      isRunningStep
                        ? "text-on-surface font-medium"
                        : isPendingInTrace || s.status === "skip" || s.status === "miss"
                          ? "text-on-surface-muted"
                          : "text-on-surface"
                    }`}
                  >
                    {s.step}
                  </span>
                  <span
                    className={`type-mono-value shrink-0 transition-colors duration-200 ${
                      isRunningStep
                        ? "text-primary"
                        : isDoneInTrace
                          ? "text-primary"
                          : isPendingInTrace
                            ? "text-on-surface-disabled"
                            : s.status === "hit"
                              ? "text-success"
                              : s.status === "block"
                                ? "text-error"
                                : s.status === "warn"
                                  ? "text-warning"
                                  : "text-on-surface-muted"
                    }`}
                  >
                    {isRunningStep
                      ? "Running"
                      : isDoneInTrace
                        ? "Done"
                        : isPendingInTrace
                          ? "Queued"
                          : s.detail}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* 3. Right Response & Diff View */}
      <section
        aria-label="Gateway Response and Prompt Diff"
        className={`bg-surface border border-border rounded-md p-4 flex-col gap-4 min-w-0 ${
          mobilePane === "response" ? "flex" : "hidden lg:flex"
        }`}
      >
        <header className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="status"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border ${badgeStyles.wrap}`}
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${badgeStyles.dot}`}
                aria-hidden="true"
              />
              <span className="type-mono-value font-semibold">
                {badgeLabel}
              </span>
            </div>
          </div>
          <span className="type-mono-value text-on-surface-muted">
            {displayedReqId}
          </span>
        </header>

        <div className="flex-1 flex flex-col bg-canvas border border-border rounded overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 bg-surface-elevated border-b border-border">
            <div role="tablist" aria-label="Response format" className="flex items-center gap-1">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "completion"}
                onClick={() => setActiveTab("completion")}
                className={`px-2.5 py-1 rounded-sm font-sans font-medium text-xs ${
                  activeTab === "completion"
                    ? "bg-surface border border-border text-on-surface"
                    : "border border-transparent text-on-surface-muted hover:text-on-surface"
                }`}
              >
                Completion
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "json"}
                onClick={() => setActiveTab("json")}
                className={`px-2.5 py-1 rounded-sm font-mono text-xs ${
                  activeTab === "json"
                    ? "bg-surface border border-border text-on-surface"
                    : "border border-transparent text-on-surface-muted hover:text-on-surface"
                }`}
              >
                Raw JSON
              </button>
            </div>
            <div className="flex items-center gap-2">
              {liveResult?.tokenshield_meta.key_source && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface border border-border text-on-surface-muted">
                  {liveResult.tokenshield_meta.key_source}
                </span>
              )}
              <span className="type-mono-value text-on-surface-muted">
                {displayedTokens} tokens
              </span>
            </div>
          </div>

          {activeTab === "completion" ? (
            <div role="tabpanel" className="p-4 flex flex-col gap-3 flex-1">
              {liveError ? (
                <pre className="bg-error-container/40 border border-error/40 rounded-sm p-3 font-mono text-mono-sm text-on-error-container overflow-x-auto whitespace-pre-wrap">
                  {liveError.detail}
                </pre>
              ) : liveResult ? (
                <p className="font-sans text-sm leading-relaxed text-on-surface whitespace-pre-wrap">
                  {liveResult.choices[0]?.message?.content ?? "(Empty completion)"}
                </p>
              ) : (
                <>
                  <p className="font-sans text-sm leading-relaxed text-on-surface">
                    {activeScenario.completionProse}
                  </p>
                  {activeScenario.completionCode && (
                    <pre className="bg-surface border border-border rounded-sm p-3 font-mono text-mono-sm text-on-surface overflow-x-auto">
                      <code>{activeScenario.completionCode}</code>
                    </pre>
                  )}
                </>
              )}
            </div>
          ) : (
            <div role="tabpanel" className="p-4 flex-1">
              <pre className="font-mono text-mono-sm text-on-surface overflow-x-auto whitespace-pre-wrap">
                <code>{jsonPayloadString}</code>
              </pre>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="type-label">Prompt Diff</h2>
            <span className="type-mono-value text-success">
              {activeScenario.diffTag}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="bg-canvas border border-border rounded p-3 flex flex-col gap-1.5">
              <span className="type-label">Incoming</span>
              <p className="font-mono text-mono-sm text-on-surface break-words">
                <HighlightedText
                  text={liveResult ? prompt : activeScenario.diffOriginalPlain}
                  highlight={liveResult ? undefined : activeScenario.diffOriginalHighlight}
                  tone={diffTone}
                />
              </p>
            </div>
            <div className="bg-canvas border border-border rounded p-3 flex flex-col gap-1.5">
              <span className="type-label">{activeScenario.diffRightLabel}</span>
              <p className="font-mono text-mono-sm text-on-surface break-words">
                <HighlightedText
                  text={
                    liveResult
                      ? `Provider: ${liveResult.tokenshield_meta.provider_used} | Tier: ${liveResult.tokenshield_meta.cache_tier}`
                      : activeScenario.diffMatchText
                  }
                  highlight={liveResult ? undefined : activeScenario.diffMatchHighlight}
                  tone={diffTone}
                />
              </p>
            </div>
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
