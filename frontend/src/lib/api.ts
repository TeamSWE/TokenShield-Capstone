import type {
  AnalyticsSummary,
  AnalyticsTimeseriesPoint,
  ApiKeyIssued,
  ApiKeySummary,
  BlockedReasonBreakdown,
  ChatCompletionRequestPayload,
  ChatCompletionResponsePayload,
  CircuitBreakerOverview,
  GatewayPolicyConfig,
  HealthResponse,
  LiveHighValueEvent,
  PlaygroundStatusResponse,
  ProjectCreatePayload,
  ProjectResponse,
  ProjectUpdatePayload,
  ProviderCredentialCreatePayload,
  ProviderCredentialItem,
  ProviderCredentialUpdatePayload,
  ProviderTestResult,
  ProviderUsageBreakdown,
  RequestLogItem,
  TimeRange,
  WorkspaceBootstrapResponse,
} from "./types";

const API_BASE_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) || "http://localhost:8000";

export function timeRangeToHours(range: TimeRange): number {
  switch (range) {
    case "1h":
      return 1;
    case "24h":
      return 24;
    case "7d":
      return 168;
    case "30d":
      return 720;
  }
}

export interface ApiResult<T> {
  data: T;
  live: boolean;
  error?: string;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
      cache: "no-store",
    });
    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const body = await response.json();
        detail = JSON.stringify(body.detail ?? body);
      } catch {
        // ignore non-json error body
      }
      throw new Error(detail);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHealth(): Promise<ApiResult<HealthResponse | null>> {
  try {
    const data = await requestJson<HealthResponse>("/health", { method: "GET" }, 15000);
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Backend unavailable",
    };
  }
}

export async function bootstrapWorkspace(payload: {
  user_id: string;
  email: string;
  name?: string;
}): Promise<ApiResult<WorkspaceBootstrapResponse | null>> {
  try {
    const data = await requestJson<WorkspaceBootstrapResponse>("/api/v1/workspaces/bootstrap", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to bootstrap workspace",
    };
  }
}

export async function fetchProjects(
  organizationId?: string | null
): Promise<ApiResult<ProjectResponse[]>> {
  try {
    const qs = organizationId ? `?organization_id=${encodeURIComponent(organizationId)}` : "";
    const data = await requestJson<ProjectResponse[]>(`/api/v1/projects${qs}`);
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load projects",
    };
  }
}

export async function createProject(
  payload: ProjectCreatePayload
): Promise<ApiResult<ProjectResponse | null>> {
  try {
    const data = await requestJson<ProjectResponse>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to create project",
    };
  }
}

export async function updateProject(
  projectId: string,
  payload: ProjectUpdatePayload
): Promise<ApiResult<ProjectResponse | null>> {
  try {
    const data = await requestJson<ProjectResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to update project",
    };
  }
}

export async function deleteProject(projectId: string): Promise<ApiResult<boolean>> {
  try {
    await requestJson<null>(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
    });
    return { data: true, live: true };
  } catch (err) {
    return {
      data: false,
      live: false,
      error: err instanceof Error ? err.message : "Failed to delete project",
    };
  }
}

export async function fetchProjectKeys(projectId: string): Promise<ApiResult<ApiKeySummary[]>> {
  try {
    const data = await requestJson<ApiKeySummary[]>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/keys`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load API keys",
    };
  }
}

export async function createApiKey(
  projectId: string,
  name: string
): Promise<ApiResult<ApiKeyIssued | null>> {
  try {
    const data = await requestJson<ApiKeyIssued>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/keys`,
      {
        method: "POST",
        body: JSON.stringify({ name }),
      }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to create API key",
    };
  }
}

export async function revokeApiKey(
  projectId: string,
  keyId: string
): Promise<ApiResult<ApiKeySummary | null>> {
  try {
    const data = await requestJson<ApiKeySummary>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/keys/${encodeURIComponent(keyId)}/revoke`,
      { method: "POST" }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to revoke API key",
    };
  }
}

export async function fetchAnalyticsSummary(
  projectId: string | null,
  hours: number
): Promise<ApiResult<AnalyticsSummary | null>> {
  try {
    const params = new URLSearchParams({ hours: String(hours) });
    if (projectId) params.set("project_id", projectId);
    const data = await requestJson<AnalyticsSummary>(`/api/v1/analytics/summary?${params.toString()}`);
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to load summary",
    };
  }
}

export async function fetchAnalyticsTimeseries(
  projectId: string | null,
  range: TimeRange
): Promise<ApiResult<AnalyticsTimeseriesPoint[]>> {
  try {
    const hours = timeRangeToHours(range);
    const bucket = hours > 48 ? "day" : "hour";
    const params = new URLSearchParams({ bucket, hours: String(hours) });
    if (projectId) params.set("project_id", projectId);
    const data = await requestJson<AnalyticsTimeseriesPoint[]>(
      `/api/v1/analytics/timeseries?${params.toString()}`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load timeseries",
    };
  }
}

export async function fetchBlockedBreakdown(
  projectId: string | null,
  hours: number
): Promise<ApiResult<BlockedReasonBreakdown[]>> {
  try {
    const params = new URLSearchParams({ hours: String(hours) });
    if (projectId) params.set("project_id", projectId);
    const data = await requestJson<BlockedReasonBreakdown[]>(
      `/api/v1/analytics/blocked?${params.toString()}`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load blocked metrics",
    };
  }
}

export async function fetchProviderBreakdown(
  projectId: string | null
): Promise<ApiResult<ProviderUsageBreakdown[]>> {
  try {
    const params = new URLSearchParams();
    if (projectId) params.set("project_id", projectId);
    const qs = params.toString();
    const data = await requestJson<ProviderUsageBreakdown[]>(
      `/api/v1/analytics/providers${qs ? `?${qs}` : ""}`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load providers",
    };
  }
}

export async function fetchRequestLogs(
  projectId: string | null,
  hours?: number,
  outcome: "all" | "hit" | "miss" | "loop" | "inject" | "failover" = "all",
  search?: string
): Promise<ApiResult<RequestLogItem[]>> {
  try {
    const params = new URLSearchParams({ outcome, limit: "150" });
    if (projectId) params.set("project_id", projectId);
    if (hours) params.set("hours", String(hours));
    if (search && search.trim()) params.set("search", search.trim());
    const data = await requestJson<RequestLogItem[]>(`/api/v1/analytics/logs?${params.toString()}`);
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load request logs",
    };
  }
}

export async function fetchCircuitBreakerOverview(
  projectId: string | null
): Promise<ApiResult<CircuitBreakerOverview | null>> {
  try {
    const params = new URLSearchParams();
    if (projectId) params.set("project_id", projectId);
    const qs = params.toString();
    const data = await requestJson<CircuitBreakerOverview>(
      `/api/v1/analytics/circuit-breakers${qs ? `?${qs}` : ""}`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to load circuit breakers",
    };
  }
}

export async function fetchRecentEvents(
  projectId: string | null,
  limit = 8
): Promise<ApiResult<LiveHighValueEvent[]>> {
  try {
    const params = new URLSearchParams({ limit: String(limit) });
    if (projectId) params.set("project_id", projectId);
    const data = await requestJson<LiveHighValueEvent[]>(
      `/api/v1/analytics/events?${params.toString()}`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: [],
      live: false,
      error: err instanceof Error ? err.message : "Failed to load recent events",
    };
  }
}

export async function fetchGatewayPolicies(): Promise<ApiResult<GatewayPolicyConfig | null>> {
  try {
    const data = await requestJson<GatewayPolicyConfig>("/api/v1/analytics/policies");
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to load gateway policies",
    };
  }
}

export async function fetchPlaygroundStatus(
  projectId: string
): Promise<ApiResult<PlaygroundStatusResponse | null>> {
  try {
    const data = await requestJson<PlaygroundStatusResponse>(
      `/api/v1/projects/${encodeURIComponent(projectId)}/playground-status`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to load playground status",
    };
  }
}

export async function sendPlaygroundCompletion(
  payload: ChatCompletionRequestPayload,
  apiKey?: string,
  extraHeaders?: Record<string, string>
): Promise<{
  ok: boolean;
  status: number;
  data?: ChatCompletionResponsePayload;
  errorDetail?: Record<string, unknown> | string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(extraHeaders || {}),
    };
    if (apiKey && apiKey.trim()) {
      headers.Authorization = apiKey.trim().startsWith("Bearer ")
        ? apiKey.trim()
        : `Bearer ${apiKey.trim()}`;
    }
    const response = await fetch(`${API_BASE_URL.replace(/\/$/, "")}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        errorDetail: (body && (body.detail ?? body)) || `HTTP ${response.status}`,
      };
    }
    return {
      ok: true,
      status: response.status,
      data: body as ChatCompletionResponsePayload,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      errorDetail: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    clearTimeout(timer);
  }
}

export const FALLBACK_BYOK_PROVIDERS: ProviderCredentialItem[] = [
  {
    id: "preview-mock-1",
    project_id: "preview",
    provider: "mock",
    display_name: "Local Mock LLM (Preview)",
    key_hint: "local-no-key",
    base_url: "http://localhost:8001",
    default_model: "mock-gpt",
    priority: 1,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export async function fetchProjectProviders(
  projectId: string
): Promise<ApiResult<ProviderCredentialItem[]>> {
  try {
    const data = await requestJson<ProviderCredentialItem[]>(
      `/api/v1/projects/${projectId}/providers`
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: FALLBACK_BYOK_PROVIDERS.map((p) => ({ ...p, project_id: projectId })),
      live: false,
      error: err instanceof Error ? err.message : "Failed to load BYOK providers",
    };
  }
}

export async function createProjectProvider(
  projectId: string,
  payload: ProviderCredentialCreatePayload
): Promise<ApiResult<ProviderCredentialItem | null>> {
  try {
    const data = await requestJson<ProviderCredentialItem>(
      `/api/v1/projects/${projectId}/providers`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to add AI provider",
    };
  }
}

export async function updateProjectProvider(
  projectId: string,
  credId: string,
  payload: ProviderCredentialUpdatePayload
): Promise<ApiResult<ProviderCredentialItem | null>> {
  try {
    const data = await requestJson<ProviderCredentialItem>(
      `/api/v1/projects/${projectId}/providers/${credId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Failed to update provider",
    };
  }
}

export async function deleteProjectProvider(
  projectId: string,
  credId: string
): Promise<ApiResult<boolean>> {
  try {
    await requestJson<null>(`/api/v1/projects/${projectId}/providers/${credId}`, {
      method: "DELETE",
    });
    return { data: true, live: true };
  } catch (err) {
    return {
      data: false,
      live: false,
      error: err instanceof Error ? err.message : "Failed to delete provider",
    };
  }
}

export async function testProjectProvider(
  projectId: string,
  credId: string
): Promise<ApiResult<ProviderTestResult | null>> {
  try {
    const data = await requestJson<ProviderTestResult>(
      `/api/v1/projects/${projectId}/providers/${credId}/test`,
      { method: "POST" }
    );
    return { data, live: true };
  } catch (err) {
    return {
      data: null,
      live: false,
      error: err instanceof Error ? err.message : "Provider connectivity test failed",
    };
  }
}
