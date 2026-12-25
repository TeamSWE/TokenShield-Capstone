"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  createProjectProvider,
  deleteProjectProvider,
  fetchProjectProviders,
  testProjectProvider,
  updateProjectProvider,
} from "@/lib/api";
import type {
  ProviderCredentialItem,
  ProviderKind,
  ProviderTestResult,
} from "@/lib/types";

interface ByokProviderVaultProps {
  projectId: string;
  projectsLive: boolean;
}

const PROVIDER_META: Record<
  ProviderKind,
  {
    label: string;
    defaultName: string;
    defaultModel: string;
    placeholderUrl: string;
    requiresKey: boolean;
    badgeClass: string;
  }
> = {
  openai: {
    label: "OpenAI",
    defaultName: "OpenAI Primary",
    defaultModel: "gpt-4o-mini",
    placeholderUrl: "https://api.openai.com",
    requiresKey: true,
    badgeClass: "bg-primary-container text-on-primary-container",
  },
  gemini: {
    label: "Gemini",
    defaultName: "Google Gemini",
    defaultModel: "gemini-2.0-flash",
    placeholderUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    requiresKey: true,
    badgeClass: "bg-success-container text-on-success-container",
  },
  ollama: {
    label: "Ollama (Local)",
    defaultName: "Local Ollama",
    defaultModel: "llama3",
    placeholderUrl: "http://localhost:11434",
    requiresKey: false,
    badgeClass: "bg-warning-container text-on-warning-container",
  },
  mock: {
    label: "Mock LLM",
    defaultName: "Mock LLM Server",
    defaultModel: "mock-gpt",
    placeholderUrl: "http://localhost:8001",
    requiresKey: false,
    badgeClass: "bg-surface-elevated text-on-surface-muted border border-border",
  },
};

export function ByokProviderVault({ projectId, projectsLive }: ByokProviderVaultProps) {
  const [providers, setProviders] = useState<ProviderCredentialItem[]>([]);
  const [providersLive, setProvidersLive] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResult>>({});
  const [vaultError, setVaultError] = useState<string | null>(null);

  // Add Provider Modal state
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [providerKind, setProviderKind] = useState<ProviderKind>("openai");
  const [displayName, setDisplayName] = useState<string>("OpenAI Primary");
  const [apiKey, setApiKey] = useState<string>("");
  const [showKey, setShowKey] = useState<boolean>(false);
  const [defaultModel, setDefaultModel] = useState<string>("gpt-4o-mini");
  const [baseUrl, setBaseUrl] = useState<string>("");
  const [priority, setPriority] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    const res = await fetchProjectProviders(projectId);
    setProviders(res.data);
    setProvidersLive(res.live && projectsLive);
    setLoading(false);
  }, [projectId, projectsLive]);

  useEffect(() => {
    void loadProviders();
  }, [loadProviders]);

  const handleOpenModal = () => {
    const nextPriority = Math.min(3, providers.length + 1);
    setProviderKind("openai");
    setDisplayName(PROVIDER_META.openai.defaultName);
    setDefaultModel(PROVIDER_META.openai.defaultModel);
    setApiKey("");
    setBaseUrl("");
    setPriority(nextPriority);
    setShowKey(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSelectProviderKind = (next: ProviderKind) => {
    setProviderKind(next);
    setDisplayName(PROVIDER_META[next].defaultName);
    setDefaultModel(PROVIDER_META[next].defaultModel);
    setApiKey("");
    setFormError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const meta = PROVIDER_META[providerKind];
    if (meta.requiresKey && !apiKey.trim()) {
      setFormError(`An API key is required for ${meta.label}.`);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const res = await createProjectProvider(projectId, {
      provider: providerKind,
      display_name: displayName.trim() || meta.defaultName,
      api_key: apiKey.trim() || undefined,
      base_url: baseUrl.trim() || undefined,
      default_model: defaultModel.trim() || meta.defaultModel,
      priority,
      is_active: true,
    });
    setSubmitting(false);
    if (res.live && res.data) {
      setModalOpen(false);
      await loadProviders();
    } else {
      setFormError(res.error ?? "Failed to store provider credential.");
    }
  };

  const handleToggleActive = async (item: ProviderCredentialItem) => {
    setVaultError(null);
    const res = await updateProjectProvider(projectId, item.id, {
      is_active: !item.is_active,
    });
    if (res.live && res.data) {
      setProviders((prev) => prev.map((p) => (p.id === item.id ? res.data! : p)));
    } else {
      setVaultError(res.error ?? "Failed to update provider status.");
    }
  };

  const handleMovePriority = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= providers.length) return;
    const current = providers[index];
    const swapWith = providers[targetIdx];
    const nextPriority = swapWith.priority === current.priority
      ? Math.max(1, current.priority + direction)
      : swapWith.priority;

    setVaultError(null);
    const [r1, r2] = await Promise.all([
      updateProjectProvider(projectId, current.id, { priority: nextPriority }),
      updateProjectProvider(projectId, swapWith.id, { priority: current.priority }),
    ]);
    if (r1.live && r2.live) {
      await loadProviders();
    } else {
      setVaultError("Failed to reorder provider priorities.");
    }
  };

  const handleTest = async (credId: string) => {
    setTestingId(credId);
    const res = await testProjectProvider(projectId, credId);
    setTestingId(null);
    if (res.data) {
      setTestResults((prev) => ({ ...prev, [credId]: res.data! }));
    } else {
      setTestResults((prev) => ({
        ...prev,
        [credId]: {
          ok: false,
          latency_ms: 0,
          message: res.error ?? "Connectivity check failed",
        },
      }));
    }
  };

  const handleDelete = async (credId: string) => {
    setVaultError(null);
    const res = await deleteProjectProvider(projectId, credId);
    if (res.live && res.data) {
      setProviders((prev) => prev.filter((p) => p.id !== credId));
    } else {
      setVaultError(res.error ?? "Failed to remove provider.");
    }
  };

  const activeMeta = PROVIDER_META[providerKind];

  return (
    <section
      aria-label="AI Providers BYOK Vault"
      className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="flex flex-wrap items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
          <h2 className="font-headline text-headline-md text-on-surface">
            AI Providers (BYOK Vault)
          </h2>
          <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-surface-elevated border border-border text-on-surface-muted tabular-nums">
            {providers.length} configured
          </span>
          {!providersLive && (
            <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container">
              Preview / Offline
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleOpenModal}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add AI Provider</span>
        </button>
      </header>

      <div
        role="note"
        className="px-3.5 py-2.5 rounded-md bg-canvas border border-border flex items-center gap-2.5"
      >
        <Lock className="w-[18px] h-[18px] text-success shrink-0" aria-hidden="true" />
        <p className="font-body text-body-sm text-on-surface-muted">
          Keys are encrypted at rest with authenticated encryption and never displayed again.
          Cache misses route in priority order with automatic HTTP 429/5xx circuit-breaker failover.
        </p>
      </div>

      {vaultError && (
        <div
          role="alert"
          className="px-3 py-2 rounded bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
        >
          {vaultError}
        </div>
      )}

      <div className="divide-y divide-border border border-border rounded-md bg-canvas overflow-hidden">
        {loading ? (
          <div className="px-4 py-8 text-center font-mono text-mono-sm text-on-surface-muted">
            Loading encrypted BYOK provider vault...
          </div>
        ) : providers.length === 0 ? (
          <div className="px-4 py-8 text-center font-mono text-mono-sm text-on-surface-muted">
            No BYOK providers configured yet. Gateway falls back to local .env Mock LLM until you
            add a provider.
          </div>
        ) : (
          providers.map((item, idx) => {
            const meta = PROVIDER_META[item.provider] ?? PROVIDER_META.mock;
            const probe = testResults[item.id];
            const priorityLabel =
              idx === 0 || item.priority === 1
                ? `Primary #${item.priority}`
                : `Fallback #${item.priority}`;

            return (
              <div
                key={item.id}
                className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-surface-elevated transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-mono-sm px-2.5 py-0.5 rounded-full tabular-nums ${
                      idx === 0 || item.priority === 1
                        ? "bg-primary-container text-on-primary-container"
                        : "bg-surface-elevated border border-border text-on-surface-muted"
                    }`}
                  >
                    {priorityLabel}
                  </span>

                  <span className={`font-mono text-mono-sm px-2 py-0.5 rounded ${meta.badgeClass}`}>
                    {meta.label}
                  </span>

                  <div className="min-w-0">
                    <p className="font-title text-title-sm text-on-surface truncate">
                      {item.display_name}
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface-muted truncate">
                      {item.default_model} / {item.key_hint}
                      {item.base_url ? ` / ${item.base_url}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {probe && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                        probe.ok
                          ? "bg-success-container text-on-success-container"
                          : "bg-error-container text-on-error-container"
                      }`}
                      title={probe.message}
                    >
                      {probe.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {probe.ok ? `OK (${probe.latency_ms.toFixed(0)}ms)` : probe.message}
                      </span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleMovePriority(idx, -1)}
                    disabled={idx === 0 || !providersLive}
                    aria-label={`Move ${item.display_name} priority up`}
                    className="p-1.5 rounded border border-border bg-surface text-on-surface-muted hover:text-on-surface disabled:opacity-40 transition-colors"
                  >
                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleMovePriority(idx, 1)}
                    disabled={idx === providers.length - 1 || !providersLive}
                    aria-label={`Move ${item.display_name} priority down`}
                    className="p-1.5 rounded border border-border bg-surface text-on-surface-muted hover:text-on-surface disabled:opacity-40 transition-colors"
                  >
                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleActive(item)}
                    disabled={!providersLive}
                    className={`px-2.5 py-1 rounded-full font-mono text-mono-sm transition-colors ${
                      item.is_active
                        ? "bg-success-container text-on-success-container"
                        : "bg-surface-elevated border border-border text-on-surface-muted"
                    }`}
                  >
                    {item.is_active ? "ACTIVE" : "PAUSED"}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleTest(item.id)}
                    disabled={testingId === item.id || !providersLive}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-surface text-on-surface font-mono text-mono-sm hover:bg-surface-elevated disabled:opacity-50 transition-colors"
                  >
                    <Activity className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    <span>{testingId === item.id ? "Testing..." : "Test"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    disabled={!providersLive}
                    aria-label={`Delete ${item.display_name}`}
                    className="p-1.5 rounded text-on-surface-muted hover:text-error hover:bg-error-container disabled:opacity-40 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add AI Provider Modal (Bottom Sheet on mobile, centered on md+) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-provider-modal-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-lg bg-surface border-t md:border border-border rounded-t-2xl md:rounded-lg max-h-[88svh] overflow-y-auto overscroll-contain pb-safe shadow-2xl">
            <div className="md:hidden w-10 h-1 rounded-full bg-border mx-auto mt-3" aria-hidden="true" />
            <header className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" aria-hidden="true" />
                <h3 id="add-provider-modal-title" className="font-headline text-headline-md text-on-surface">
                  Add AI Provider (BYOK)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleCreate} className="p-5 flex flex-col gap-4">
              <div className="px-3 py-2.5 rounded bg-canvas border border-border flex items-center gap-2">
                <Lock className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <p className="font-body text-body-sm text-on-surface-muted">
                  Keys are encrypted at rest with authenticated encryption and never displayed again.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="byok-provider" className="font-label text-label-sm text-on-surface-muted">
                    Provider
                  </label>
                  <select
                    id="byok-provider"
                    value={providerKind}
                    onChange={(e) => handleSelectProviderKind(e.target.value as ProviderKind)}
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="openai">OpenAI</option>
                    <option value="gemini">Gemini</option>
                    <option value="ollama">Ollama (Local)</option>
                    <option value="mock">Mock LLM</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="byok-priority" className="font-label text-label-sm text-on-surface-muted">
                    Failover Priority
                  </label>
                  <select
                    id="byok-priority"
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value={1}>Primary (#1)</option>
                    <option value={2}>Fallback (#2)</option>
                    <option value={3}>Fallback (#3)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="byok-display-name" className="font-label text-label-sm text-on-surface-muted">
                    Display Name
                  </label>
                  <input
                    id="byok-display-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="byok-default-model" className="font-label text-label-sm text-on-surface-muted">
                    Default Model
                  </label>
                  <input
                    id="byok-default-model"
                    type="text"
                    required
                    value={defaultModel}
                    onChange={(e) => setDefaultModel(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {activeMeta.requiresKey && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="byok-api-key" className="font-label text-label-sm text-on-surface-muted">
                    API Key
                  </label>
                  <div className="relative">
                    <input
                      id="byok-api-key"
                      type={showKey ? "text" : "password"}
                      required={activeMeta.requiresKey}
                      placeholder={providerKind === "openai" ? "sk-..." : "AIza..."}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="w-full pl-3 pr-10 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((prev) => !prev)}
                      aria-label={showKey ? "Hide API key" : "Show API key"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface"
                    >
                      {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="byok-base-url" className="font-label text-label-sm text-on-surface-muted">
                  Custom Base URL (Optional)
                </label>
                <input
                  id="byok-base-url"
                  type="url"
                  placeholder={activeMeta.placeholderUrl}
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded border border-border text-on-surface-muted hover:text-on-surface font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60"
                >
                  {submitting ? "Encrypting & Saving..." : "Save Provider"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
