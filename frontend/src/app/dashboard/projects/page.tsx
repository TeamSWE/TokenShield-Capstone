"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  FolderKanban,
  KeyRound,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useProjects } from "@/lib/project-context";
import type { ProjectEnvironment, ProjectResponse } from "@/lib/types";

const ENV_FILTERS: Array<{ value: "all" | ProjectEnvironment; label: string }> = [
  { value: "all", label: "All" },
  { value: "production", label: "Production" },
  { value: "staging", label: "Staging" },
  { value: "development", label: "Development" },
];

function getEnvBadge(env: ProjectEnvironment) {
  if (env === "production") {
    return {
      short: "PROD",
      cls: "bg-success-container text-on-success-container",
    };
  }
  if (env === "staging") {
    return {
      short: "STG",
      cls: "bg-warning-container text-on-warning-container",
    };
  }
  return {
    short: "DEV",
    cls: "bg-surface-elevated border border-border text-on-surface-muted",
  };
}

function ProjectsManagementContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    organization,
    projects,
    activeProject,
    setActiveProjectId,
    createProject,
    updateProject,
    deleteProject,
    isLoading,
  } = useProjects();

  const [search, setSearch] = useState("");
  const [envFilter, setEnvFilter] = useState<"all" | ProjectEnvironment>("all");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectResponse | null>(null);
  const [name, setName] = useState("");
  const [environment, setEnvironment] = useState<ProjectEnvironment>("development");
  const [description, setDescription] = useState("");
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(100);
  const [dailyBudgetUsd, setDailyBudgetUsd] = useState(10);
  const [rateLimitRps, setRateLimitRps] = useState(5);
  const [maxTokensPerMin, setMaxTokensPerMin] = useState(100000);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<ProjectResponse | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreateModal = () => {
    setEditingProject(null);
    setName("");
    setEnvironment("development");
    setDescription("");
    setMonthlyBudgetUsd(100);
    setDailyBudgetUsd(10);
    setRateLimitRps(5);
    setMaxTokensPerMin(100000);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (project: ProjectResponse) => {
    setOpenMenuId(null);
    setEditingProject(project);
    setName(project.name);
    setEnvironment(project.environment);
    setDescription(project.description || "");
    setMonthlyBudgetUsd(project.monthly_budget_usd);
    setDailyBudgetUsd(project.daily_budget_usd);
    setRateLimitRps(project.rate_limit_rps);
    setMaxTokensPerMin(project.max_tokens_per_min);
    setFormError(null);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      openCreateModal();
    }
  }, [searchParams]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (envFilter !== "all" && p.environment !== envFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.description || ""} ${p.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, search, envFilter]);

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setFormError("Project name must be at least 2 characters.");
      return;
    }
    setSubmitting(true);
    setFormError(null);

    if (editingProject) {
      const res = await updateProject(editingProject.id, {
        name: name.trim(),
        environment,
        description: description.trim() || undefined,
        monthly_budget_usd: monthlyBudgetUsd,
        daily_budget_usd: dailyBudgetUsd,
        rate_limit_rps: rateLimitRps,
        rate_limit_rpm: rateLimitRps * 60,
        max_tokens_per_min: maxTokensPerMin,
      });
      setSubmitting(false);
      if (res.ok) {
        setModalOpen(false);
      } else {
        setFormError(res.error || "Failed to update project.");
      }
      return;
    }

    const res = await createProject({
      name: name.trim(),
      environment,
      description: description.trim() || undefined,
      monthly_budget_usd: monthlyBudgetUsd,
      daily_budget_usd: dailyBudgetUsd,
      rate_limit_rps: rateLimitRps,
      rate_limit_rpm: rateLimitRps * 60,
      max_tokens_per_min: maxTokensPerMin,
    });
    setSubmitting(false);
    if (res.ok) {
      setModalOpen(false);
    } else {
      setFormError(res.error || "Failed to create project.");
    }
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    if (deleteConfirmName.trim() !== deleteTarget.name) {
      setDeleteError("Project name does not match.");
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const res = await deleteProject(deleteTarget.id);
    setDeleting(false);
    if (res.ok) {
      setDeleteTarget(null);
      setDeleteConfirmName("");
    } else {
      setDeleteError(res.error || "Failed to delete project.");
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header */}
      <section className="bg-surface border border-border rounded-md p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-primary" aria-hidden="true" />
              <h2 className="font-headline text-headline-md text-on-surface">
                {organization?.name || "Workspace Projects"}
              </h2>
              <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-surface-elevated border border-border text-on-surface-muted tabular-nums">
                {projects.length} {projects.length === 1 ? "project" : "projects"}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-muted">
              Each project has isolated API keys, BYOK AI providers, semantic cache indices, and
              FinOps budget limits.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Project</span>
          </button>
        </div>

        {/* Search + Environment Filter Pills */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
          <div className="relative flex-1 max-w-sm">
            <Search
              className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full pl-9 pr-3 py-1.5 rounded bg-canvas border border-border font-body text-body-sm text-on-surface placeholder:text-on-surface-disabled focus:border-primary focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by environment"
            className="inline-flex items-center gap-1 p-1 rounded bg-canvas border border-border self-start sm:self-auto"
          >
            {ENV_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setEnvFilter(f.value)}
                className={`px-2.5 py-1 rounded-sm font-label text-label-sm transition-colors ${
                  envFilter === f.value
                    ? "bg-surface-elevated border border-border text-on-surface"
                    : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Project Cards Grid / Empty State */}
      {isLoading && projects.length === 0 ? (
        <div className="bg-surface border border-border rounded-md p-10 text-center font-mono text-mono-sm text-on-surface-muted">
          Bootstrapping organization workspace...
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-surface border border-border rounded-md p-10 flex flex-col items-center text-center gap-3">
          <div className="w-11 h-11 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-primary">
            <FolderKanban className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-headline text-headline-md text-on-surface">
              {projects.length === 0 ? "No projects in this workspace" : "No matching projects"}
            </h3>
            <p className="font-body text-body-sm text-on-surface-muted max-w-md">
              {projects.length === 0
                ? "Create your first project to issue gateway API keys, configure BYOK providers, and track FinOps savings."
                : "Try clearing your search query or switching the environment filter."}
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create Your First Project</span>
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label="Workspace Projects"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-stretch"
        >
          {filteredProjects.map((proj) => {
            const isActive = proj.id === activeProject?.id;
            const env = getEnvBadge(proj.environment);
            const spendPct = Math.min(
              100,
              proj.monthly_budget_usd > 0
                ? (proj.monthly_spend_usd / proj.monthly_budget_usd) * 100
                : 0
            );
            const barClass =
              spendPct >= 100 ? "bg-error" : spendPct >= 80 ? "bg-warning" : "bg-success";

            return (
              <article
                key={proj.id}
                className={`relative bg-surface rounded-md p-5 flex flex-col justify-between h-full gap-4 border transition-colors ${
                  isActive
                    ? "border-primary shadow-[0_0_0_1px_rgba(59,130,246,0.25)]"
                    : "border-border hover:border-border-subtle"
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-headline text-headline-md text-on-surface truncate">
                          {proj.name}
                        </h3>
                        <span className={`font-mono text-[10px] px-2 py-0.5 rounded ${env.cls}`}>
                          {env.short}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Active
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-muted mt-1 line-clamp-2">
                        {proj.description || "Isolated LLM gateway workspace & semantic cache."}
                      </p>
                    </div>

                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`More actions for ${proj.name}`}
                        onClick={() =>
                          setOpenMenuId((prev) => (prev === proj.id ? null : proj.id))
                        }
                        className="p-1.5 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated"
                      >
                        <MoreVertical className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {openMenuId === proj.id && (
                        <div className="absolute right-0 mt-1 w-40 rounded bg-surface-elevated border border-border shadow-lg py-1 z-20">
                          <button
                            type="button"
                            onClick={() => openEditModal(proj)}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 font-label text-label-sm text-on-surface hover:bg-surface"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit Settings</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteTarget(proj);
                              setDeleteConfirmName("");
                              setDeleteError(null);
                            }}
                            className="w-full px-3 py-1.5 text-left flex items-center gap-2 font-label text-label-sm text-error hover:bg-error-container/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete Project</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 3 Compact Inline Mono Metrics */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle">
                    <div className="flex flex-col">
                      <span className="font-label text-[11px] text-on-surface-muted">
                        Spend / Cap
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                        ${proj.monthly_spend_usd.toFixed(2)} / ${proj.monthly_budget_usd.toFixed(0)}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label text-[11px] text-on-surface-muted">
                        API Keys
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                        {proj.api_keys_count}
                      </span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label text-[11px] text-on-surface-muted">
                        Providers
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                        {proj.providers_count}
                      </span>
                    </div>
                  </div>

                  {/* Budget Progress Bar */}
                  <div className="flex flex-col gap-1">
                    <div className="w-full h-1.5 rounded-full bg-canvas overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barClass}`}
                        style={{ width: `${Math.max(2, spendPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-on-surface-muted tabular-nums">
                      <span>{spendPct.toFixed(1)}% monthly cap</span>
                      <span>{proj.rate_limit_rps} req/s</span>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProjectId(proj.id);
                      router.push("/dashboard");
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                  >
                    <span>Open Dashboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProjectId(proj.id);
                      router.push("/dashboard/keys");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-canvas border border-border font-label text-label-sm text-on-surface hover:bg-surface-elevated transition-colors whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    <span>Keys &amp; Providers</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Create / Edit Project Modal (Bottom Sheet on mobile) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-lg bg-surface border-t md:border border-border rounded-t-2xl md:rounded-lg max-h-[88svh] overflow-y-auto overscroll-contain pb-safe shadow-2xl">
            <div className="md:hidden w-10 h-1 rounded-full bg-border mx-auto mt-3" aria-hidden="true" />
            <header className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 id="project-modal-title" className="font-headline text-headline-md text-on-surface">
                {editingProject ? `Edit ${editingProject.name}` : "Create New Project"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-elevated"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleSaveProject} className="p-5 flex flex-col gap-4">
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
                  <label htmlFor="proj-name" className="font-label text-label-sm text-on-surface-muted">
                    Project Name
                  </label>
                  <input
                    id="proj-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Customer Support Bot"
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-env" className="font-label text-label-sm text-on-surface-muted">
                    Environment
                  </label>
                  <select
                    id="proj-env"
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value as ProjectEnvironment)}
                    className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    <option value="development">development</option>
                    <option value="staging">staging</option>
                    <option value="production">production</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="proj-desc" className="font-label text-label-sm text-on-surface-muted">
                  Description
                </label>
                <input
                  id="proj-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional workload description"
                  className="w-full px-3 py-2 rounded bg-canvas border border-border font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-monthly" className="font-label text-label-sm text-on-surface-muted">
                    Monthly ($)
                  </label>
                  <input
                    id="proj-monthly"
                    type="number"
                    min={1}
                    step={5}
                    value={monthlyBudgetUsd}
                    onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-daily" className="font-label text-label-sm text-on-surface-muted">
                    Daily ($)
                  </label>
                  <input
                    id="proj-daily"
                    type="number"
                    min={1}
                    step={1}
                    value={dailyBudgetUsd}
                    onChange={(e) => setDailyBudgetUsd(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-rps" className="font-label text-label-sm text-on-surface-muted">
                    Rate (req/s)
                  </label>
                  <input
                    id="proj-rps"
                    type="number"
                    min={1}
                    value={rateLimitRps}
                    onChange={(e) => setRateLimitRps(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="proj-tpm" className="font-label text-label-sm text-on-surface-muted">
                    Max Tok/Min
                  </label>
                  <input
                    id="proj-tpm"
                    type="number"
                    min={1000}
                    step={1000}
                    value={maxTokensPerMin}
                    onChange={(e) => setMaxTokensPerMin(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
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
                  {submitting
                    ? "Saving..."
                    : editingProject
                      ? "Save Changes"
                      : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Bottom Sheet on mobile) */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-md bg-surface border-t md:border border-border rounded-t-2xl md:rounded-lg max-h-[88svh] overflow-y-auto overscroll-contain pb-safe shadow-2xl">
            <div className="md:hidden w-10 h-1 rounded-full bg-border mx-auto mt-3" aria-hidden="true" />
            <header className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 id="delete-project-title" className="font-headline text-headline-md text-error">
                Delete Project
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close modal"
                className="p-1 rounded text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <form onSubmit={handleConfirmDelete} className="p-5 flex flex-col gap-4">
              {projects.length <= 1 && (
                <div className="px-3 py-2 rounded bg-warning-container border border-warning/40 font-body text-body-sm text-on-warning-container">
                  Keep at least 1 active project recommended. Deleting your last project will
                  leave your workspace empty until you create another.
                </div>
              )}

              <p className="font-body text-body-sm text-on-surface-muted">
                This will permanently delete <strong className="text-on-surface">{deleteTarget.name}</strong> and
                cascade-remove all its API keys, BYOK provider credentials, cache entries, and logs.
              </p>

              {deleteError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded bg-error-container border border-error/40 font-body text-body-sm text-on-error-container"
                >
                  {deleteError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirm-delete-name" className="font-label text-label-sm text-on-surface-muted">
                  Type <span className="font-mono text-on-surface">{deleteTarget.name}</span> to confirm
                </label>
                <input
                  id="confirm-delete-name"
                  type="text"
                  required
                  value={deleteConfirmName}
                  onChange={(e) => setDeleteConfirmName(e.target.value)}
                  placeholder={deleteTarget.name}
                  className="w-full px-3 py-2 rounded bg-canvas border border-border font-mono text-mono-sm text-on-surface focus:border-error focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-3.5 py-2 rounded border border-border text-on-surface-muted hover:text-on-surface font-label text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleting || deleteConfirmName.trim() !== deleteTarget.name}
                  className="px-4 py-2 rounded bg-error text-white font-label text-label-lg hover:opacity-90 disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-surface border border-border rounded-md p-8 text-center font-mono text-mono-sm text-on-surface-muted">
          Loading workspace projects...
        </div>
      }
    >
      <ProjectsManagementContent />
    </Suspense>
  );
}
