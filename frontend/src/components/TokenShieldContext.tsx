"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchHealth } from "@/lib/api";
import { useProjects } from "@/lib/project-context";
import type { ApiKeyIssued, HealthResponse, ProjectResponse, TimeRange } from "@/lib/types";

interface TokenShieldContextValue {
  projects: ProjectResponse[];
  selectedProject: ProjectResponse | null;
  selectedProjectId: string | null;
  setSelectedProjectId: (id: string) => void;
  projectsLive: boolean;
  loadingProjects: boolean;
  backendError: string | null;
  timeRange: TimeRange;
  setTimeRange: (range: TimeRange) => void;
  health: HealthResponse | null;
  healthLive: boolean;
  refreshMetadata: () => Promise<void>;
  isCreateKeyModalOpen: boolean;
  openCreateKeyModal: () => void;
  closeCreateKeyModal: () => void;
  lastIssuedKey: ApiKeyIssued | null;
  setLastIssuedKey: (key: ApiKeyIssued | null) => void;
}

const TokenShieldContext = createContext<TokenShieldContextValue | null>(null);

export function TokenShieldProvider({ children }: { children: React.ReactNode }) {
  const {
    projects,
    activeProject,
    setActiveProjectId,
    refreshProjects,
    isLoading,
    projectsLive,
    backendError,
  } = useProjects();

  const [timeRange, setTimeRange] = useState<TimeRange>("24h");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLive, setHealthLive] = useState<boolean>(false);
  const [isCreateKeyModalOpen, setIsCreateKeyModalOpen] = useState<boolean>(false);
  const [lastIssuedKey, setLastIssuedKey] = useState<ApiKeyIssued | null>(null);

  const refreshHealth = useCallback(async () => {
    const healthRes = await fetchHealth();
    setHealth(healthRes.data);
    setHealthLive(healthRes.live);
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const refreshMetadata = useCallback(async () => {
    await Promise.all([refreshHealth(), refreshProjects()]);
  }, [refreshHealth, refreshProjects]);

  const openCreateKeyModal = useCallback(() => setIsCreateKeyModalOpen(true), []);
  const closeCreateKeyModal = useCallback(() => setIsCreateKeyModalOpen(false), []);

  const value = useMemo<TokenShieldContextValue>(
    () => ({
      projects,
      selectedProject: activeProject,
      selectedProjectId: activeProject?.id ?? null,
      setSelectedProjectId: setActiveProjectId,
      projectsLive,
      loadingProjects: isLoading,
      backendError,
      timeRange,
      setTimeRange,
      health,
      healthLive,
      refreshMetadata,
      isCreateKeyModalOpen,
      openCreateKeyModal,
      closeCreateKeyModal,
      lastIssuedKey,
      setLastIssuedKey,
    }),
    [
      projects,
      activeProject,
      setActiveProjectId,
      projectsLive,
      isLoading,
      backendError,
      timeRange,
      health,
      healthLive,
      refreshMetadata,
      isCreateKeyModalOpen,
      openCreateKeyModal,
      closeCreateKeyModal,
      lastIssuedKey,
    ]
  );

  return <TokenShieldContext.Provider value={value}>{children}</TokenShieldContext.Provider>;
}

export function useTokenShield(): TokenShieldContextValue {
  const ctx = useContext(TokenShieldContext);
  if (!ctx) {
    throw new Error("useTokenShield must be used inside TokenShieldProvider");
  }
  return ctx;
}
