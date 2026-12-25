"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { ByokProviderVault } from "@/components/ByokProviderVault";
import { useTokenShield } from "@/components/TokenShieldContext";
import { fetchAnalyticsSummary, fetchProjectKeys, revokeApiKey, updateProject } from "@/lib/api";
import type { ApiKeySummary } from "@/lib/types";

export default function ApiKeysAndBudgetsPage() {
  const {
    selectedProject,
    projectsLive,
    refreshMetadata,
    openCreateKeyModal,
    lastIssuedKey,
  } = useTokenShield();

  const [keys, setKeys] = useState<ApiKeySummary[]>([]);
  const [loadingKeys, setLoadingKeys] = useState<boolean>(true);

  const [monthlySpendUsd, setMonthlySpendUsd] = useState<number>(0);
  const [rateLimitRpm, setRateLimitRpm] = useState<number>(60);
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState<number>(100);
  const [projectName, setProjectName] = useState<string>("");
  const [savedBanner, setSavedBanner] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<"keys" | "providers">("keys");

  useEffect(() => {
    if (!selectedProject) return;
    setRateLimitRpm(selectedProject.rate_limit_rpm);
    setMonthlyBudgetUsd(selectedProject.monthly_budget_usd);
    setProjectName(selectedProject.name);
  }, [selectedProject]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!selectedProject || !projectsLive) {
        setKeys([]);
        setMonthlySpendUsd(0);
        setLoadingKeys(false);
        return;
      }
      setLoadingKeys(true);
      const [keysRes, sumRes] = await Promise.all([
        fetchProjectKeys(selectedProject.id),
        fetchAnalyticsSummary(selectedProject.id, 720),
      ]);

      if (!active) return;
      setKeys(keysRes.live ? keysRes.data : []);
      setMonthlySpendUsd(sumRes.live && sumRes.data ? sumRes.data.total_cost_usd : 0);
      setLoadingKeys(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [selectedProject, projectsLive, lastIssuedKey]);

  const budgetPct = Math.min(
    100,
    monthlyBudgetUsd > 0 ? (monthlySpendUsd / monthlyBudgetUsd) * 100 : 0
  );

  const handleSaveGuardrails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    setSaving(true);
    setSaveError(null);
    const res = await updateProject(selectedProject.id, {
      name: projectName.trim() || undefined,
      monthly_budget_usd: monthlyBudgetUsd,
      rate_limit_rpm: rateLimitRpm,
    });
    setSaving(false);

    if (res.live && res.data) {
      await refreshMetadata();
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } else {
      setSaveError(res.error ?? "Failed to update project guardrails.");
    }
  };

  const handleRevoke = async (keyId: string) => {
    if (!selectedProject) return;
    const res = await revokeApiKey(selectedProject.id, keyId);
    if (res.live && res.data) {
      setKeys((prev) => prev.map((k) => (k.id === keyId ? res.data! : k)));
    }
  };

  if (!selectedProject) {
    return (
      <div className="bg-surface border border-border rounded-md p-8 text-center font-mono text-mono-sm text-on-surface-muted">
        No live project found in PostgreSQL. Seed or create a project via POST /api/v1/projects to
        manage budgets and API keys.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="API Keys and BYOK Provider Vault"
        className="inline-flex items-center gap-1 p-1 rounded-md bg-surface border border-border self-start"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "keys"}
          onClick={() => setActiveTab("keys")}
          className={`px-3.5 py-1.5 rounded font-label text-label-lg transition-colors ${
            activeTab === "keys"
              ? "bg-surface-elevated border border-border text-on-surface"
              : "text-on-surface-muted hover:text-on-surface"
          }`}
        >
          API Keys &amp; Budgets
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "providers"}
          onClick={() => setActiveTab("providers")}
          className={`px-3.5 py-1.5 rounded font-label text-label-lg transition-colors ${
            activeTab === "providers"
              ? "bg-surface-elevated border border-border text-on-surface"
              : "text-on-surface-muted hover:text-on-surface"
          }`}
        >
          AI Providers (BYOK Vault)
        </button>
      </div>

      {activeTab === "providers" ? (
        <ByokProviderVault projectId={selectedProject.id} projectsLive={projectsLive} />
      ) : (
        <>
      {/* 1. Project Budget & Rate Limit Card */}
      <section
        aria-label="Project Budget and Rate Limits"
        className="bg-surface border border-border rounded-md p-5 flex flex-col gap-5"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-headline text-headline-md text-on-surface">
              Project Budget &amp; Rate Limits
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-elevated border border-border font-mono text-mono-sm text-on-surface-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
              {selectedProject.name} — ${monthlyBudgetUsd.toFixed(0)}/mo Cap
            </span>
          </div>
          {savedBanner && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Guardrails saved to PostgreSQL
            </span>
          )}
        </header>

        {saveError && (
          <div
            role="alert"
            className="px-3 py-2 rounded bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
          >
            {saveError}
          </div>
        )}

        {/* Monthly Budget Usage Progress Bar */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-label text-label-sm uppercase text-on-surface-muted">
                Monthly Budget Usage (30d)
              </span>
              <span
                className={`font-mono text-mono-sm px-2 py-0.5 rounded-full tabular-nums ${
                  budgetPct >= 80
                    ? "bg-warning-container text-on-warning-container"
                    : "bg-success-container text-on-success-container"
                }`}
              >
                {budgetPct.toFixed(1)}% used
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-mono-md text-on-surface tabular-nums">
                ${monthlySpendUsd.toFixed(4)}
              </span>
              <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                / ${monthlyBudgetUsd.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="relative pt-1 pb-5">
            <div className="w-full h-2.5 rounded-full bg-surface-elevated border border-border overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetPct >= 80 ? "bg-warning" : "bg-success"
                }`}
                style={{ width: `${Math.max(2, budgetPct)}%` }}
                role="progressbar"
                aria-valuenow={monthlySpendUsd}
                aria-valuemin={0}
                aria-valuemax={monthlyBudgetUsd}
                aria-label={`Monthly budget usage: $${monthlySpendUsd.toFixed(4)} of $${monthlyBudgetUsd.toFixed(2)}`}
              />
            </div>
            <div className="absolute top-0 left-[80%] -translate-x-1/2 flex flex-col items-center pointer-events-none">
              <div className="w-0.5 h-4 bg-warning rounded-full" />
              <span className="font-mono text-mono-sm text-warning whitespace-nowrap tabular-nums">
                80% alert (${(monthlyBudgetUsd * 0.8).toFixed(0)})
              </span>
            </div>
          </div>
        </div>

        {/* Inline Editable Project Name, Rate Limit & Monthly Budget */}
        <form
          onSubmit={handleSaveGuardrails}
          className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md items-end pt-2 border-t border-border"
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="project-name-input"
              className="font-label text-label-sm text-on-surface-muted"
            >
              Project Name
            </label>
            <input
              id="project-name-input"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="rate-limit-rpm"
              className="font-label text-label-sm text-on-surface-muted"
            >
              Token-Bucket Limit (req/min)
            </label>
            <input
              id="rate-limit-rpm"
              type="number"
              min={1}
              max={100000}
              value={rateLimitRpm}
              onChange={(e) => setRateLimitRpm(Number(e.target.value))}
              className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="monthly-budget-cap"
              className="font-label text-label-sm text-on-surface-muted"
            >
              Monthly Budget Cap ($)
            </label>
            <input
              id="monthly-budget-cap"
              type="number"
              min={1}
              step={5}
              value={monthlyBudgetUsd}
              onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value))}
              className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div className="flex md:justify-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? "Saving..." : "Save Guardrails"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Active API Keys Table */}
      <section aria-label="Active API Keys" className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-headline text-headline-md text-on-surface">Project API Keys</h2>
            <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-surface-elevated border border-border text-on-surface-muted tabular-nums">
              {keys.length} keys
            </span>
          </div>

          <button
            type="button"
            onClick={openCreateKeyModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-lg transition-colors duration-state-change ease-state-change hover:opacity-90 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Generate New Key</span>
          </button>
        </div>

        <div
          role="note"
          className="px-3.5 py-2.5 rounded-md bg-surface border border-border flex items-center gap-2.5"
        >
          <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
          <p className="font-body text-body-sm text-on-surface-muted">
            Keys are stored as salted SHA-256 hashes. Plaintext keys are shown only once on
            creation.
          </p>
        </div>

        {/* Mobile Native List View */}
        <div className="md:hidden divide-y divide-border bg-surface border border-border rounded-md">
          {keys.length === 0 ? (
            <div className="px-4 py-8 text-center font-mono text-mono-sm text-on-surface-muted">
              {loadingKeys
                ? "Loading API keys from PostgreSQL..."
                : "No API keys issued for this project yet."}
            </div>
          ) : (
            keys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-title text-title-sm text-on-surface truncate">
                      {k.name}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full font-mono text-[10px] shrink-0 ${
                        k.is_active
                          ? "bg-success-container text-on-success-container"
                          : "bg-error-container text-on-error-container"
                      }`}
                    >
                      {k.is_active ? "ACTIVE" : "REVOKED"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    <span>{k.key_prefix}••••</span>
                    <span>Created {k.created_at.slice(0, 10)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!k.is_active}
                  aria-label={`Revoke ${k.name} key`}
                  onClick={() => handleRevoke(k.id)}
                  className="p-2.5 rounded-md text-on-surface-muted hover:text-error hover:bg-error-container disabled:opacity-40 transition-colors shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
                >
                  <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block w-full overflow-x-auto bg-surface border border-border rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-elevated">
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Key Name
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Key Prefix
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Created
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted whitespace-nowrap">
                  Last Used
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted text-center whitespace-nowrap">
                  Status
                </th>
                <th className="px-3 py-2.5 font-label text-label-sm uppercase text-on-surface-muted text-right whitespace-nowrap">
                  Revoke
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {keys.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center font-mono text-mono-sm text-on-surface-muted"
                  >
                    {loadingKeys
                      ? "Loading API keys from PostgreSQL..."
                      : "No API keys issued for this project yet."}
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id} className="hover:bg-surface-elevated transition-colors">
                    <td className="px-3 py-3 whitespace-nowrap font-title text-title-sm text-on-surface">
                      {k.name}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-mono text-mono-sm text-on-surface-muted">
                      {k.key_prefix}••••
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-body text-body-sm text-on-surface-muted tabular-nums">
                      {k.created_at.slice(0, 10)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-mono text-mono-sm text-on-surface tabular-nums">
                      {k.last_used_at ? k.last_used_at.slice(0, 19).replace("T", " ") : "Never"}
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-mono text-mono-sm ${
                          k.is_active
                            ? "bg-success-container text-on-success-container"
                            : "bg-error-container text-on-error-container"
                        }`}
                      >
                        {k.is_active ? "ACTIVE" : "REVOKED"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={!k.is_active}
                        aria-label={`Revoke ${k.name} key`}
                        onClick={() => handleRevoke(k.id)}
                        className="p-1.5 rounded text-on-surface-muted hover:text-error hover:bg-error-container disabled:opacity-40 transition-colors"
                      >
                        <Trash2 className="w-[18px] h-[18px]" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  );
}
