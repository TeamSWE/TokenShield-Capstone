"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  bootstrapWorkspace,
  createProject as apiCreateProject,
  deleteProject as apiDeleteProject,
  fetchProjects as apiFetchProjects,
  updateProject as apiUpdateProject,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type {
  OrganizationResponse,
  ProjectCreatePayload,
  ProjectResponse,
  ProjectUpdatePayload,
} from "@/lib/types";

const ACTIVE_PROJECT_STORAGE_KEY = "kella.active_project_id.v1";

interface ProjectContextValue {
  organization: OrganizationResponse | null;
  projects: ProjectResponse[];
  activeProject: ProjectResponse | null;
  setActiveProjectId: (id: string) => void;
  refreshProjects: () => Promise<void>;
  createProject: (
    payload: Omit<ProjectCreatePayload, "organization_id">
  ) => Promise<{ ok: boolean; project?: ProjectResponse; error?: string }>;
  updateProject: (
    projectId: string,
    payload: ProjectUpdatePayload
  ) => Promise<{ ok: boolean; project?: ProjectResponse; error?: string }>;
  deleteProject: (projectId: string) => Promise<{ ok: boolean; error?: string }>;
  isLoading: boolean;
  projectsLive: boolean;
  backendError: string | null;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const { session, hydrated } = useAuth();
  const [organization, setOrganization] = useState<OrganizationResponse | null>(null);
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [activeProjectId, setActiveProjectIdState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(ACTIVE_PROJECT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [projectsLive, setProjectsLive] = useState<boolean>(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  const setActiveProjectId = useCallback((id: string) => {
    setActiveProjectIdState(id);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, id);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const syncSelectedId = useCallback(
    (list: ProjectResponse[]) => {
      setActiveProjectIdState((prev) => {
        if (prev && list.some((p) => p.id === prev)) {
          return prev;
        }
        const firstId = list[0]?.id ?? null;
        if (firstId && typeof window !== "undefined") {
          try {
            window.localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, firstId);
          } catch {
            // ignore
          }
        }
        return firstId;
      });
    },
    []
  );

  const bootstrap = useCallback(async () => {
    if (!hydrated || !session) return;
    setIsLoading(true);
    const res = await bootstrapWorkspace({
      user_id: session.email,
      email: session.email,
      name: session.name,
    });
    if (res.live && res.data) {
      setOrganization(res.data.organization);
      setProjects(res.data.projects);
      setProjectsLive(true);
      setBackendError(null);
      syncSelectedId(res.data.projects);
    } else {
      setProjectsLive(false);
      setBackendError(res.error ?? "Failed to bootstrap workspace");
    }
    setIsLoading(false);
  }, [hydrated, session, syncSelectedId]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const refreshProjects = useCallback(async () => {
    if (!organization) {
      await bootstrap();
      return;
    }
    setIsLoading(true);
    const res = await apiFetchProjects(organization.id);
    if (res.live) {
      setProjects(res.data);
      setProjectsLive(true);
      setBackendError(null);
      syncSelectedId(res.data);
    } else {
      setProjectsLive(false);
      setBackendError(res.error ?? "Failed to load projects");
    }
    setIsLoading(false);
  }, [organization, bootstrap, syncSelectedId]);

  const createProject = useCallback(
    async (payload: Omit<ProjectCreatePayload, "organization_id">) => {
      if (!organization) {
        return { ok: false, error: "Workspace organization is not loaded yet." };
      }
      const res = await apiCreateProject({
        ...payload,
        organization_id: organization.id,
      });
      if (res.live && res.data) {
        setProjects((prev) => [res.data!, ...prev]);
        setActiveProjectId(res.data.id);
        return { ok: true, project: res.data };
      }
      return { ok: false, error: res.error ?? "Failed to create project." };
    },
    [organization, setActiveProjectId]
  );

  const updateProject = useCallback(
    async (projectId: string, payload: ProjectUpdatePayload) => {
      const res = await apiUpdateProject(projectId, payload);
      if (res.live && res.data) {
        setProjects((prev) => prev.map((p) => (p.id === projectId ? res.data! : p)));
        return { ok: true, project: res.data };
      }
      return { ok: false, error: res.error ?? "Failed to update project." };
    },
    []
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      const res = await apiDeleteProject(projectId);
      if (res.live && res.data) {
        setProjects((prev) => {
          const remaining = prev.filter((p) => p.id !== projectId);
          syncSelectedId(remaining);
          return remaining;
        });
        return { ok: true };
      }
      return { ok: false, error: res.error ?? "Failed to delete project." };
    },
    [syncSelectedId]
  );

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  const value = useMemo<ProjectContextValue>(
    () => ({
      organization,
      projects,
      activeProject,
      setActiveProjectId,
      refreshProjects,
      createProject,
      updateProject,
      deleteProject,
      isLoading,
      projectsLive,
      backendError,
    }),
    [
      organization,
      projects,
      activeProject,
      setActiveProjectId,
      refreshProjects,
      createProject,
      updateProject,
      deleteProject,
      isLoading,
      projectsLive,
      backendError,
    ]
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProjects(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) {
    throw new Error("useProjects must be used inside ProjectProvider");
  }
  return ctx;
}
