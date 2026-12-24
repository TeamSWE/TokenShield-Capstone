"""SaaS Telemetry & Cost-Savings Analytics Routes (Sub-Group 5, FR-SAAS-03)."""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.saas.database import get_db_session
from app.saas.models import CircuitBreakerEvent, RequestLog

router = APIRouter(prefix="/api/v1/analytics", tags=["SaaS Analytics"])


class AnalyticsSummaryResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    total_requests: int
    cache_hits: int
    cache_hit_rate: float
    total_tokens: int
    total_cost_usd: float
    total_saved_usd: float
    avg_latency_ms: float
    blocked_requests: int


class AnalyticsTimeseriesPoint(BaseModel):
    model_config = ConfigDict(frozen=True)

    bucket_start: str
    requests: int
    cache_hits: int
    blocked_requests: int
    total_tokens: int
    cost_usd: float
    saved_usd: float
    avg_latency_ms: float


class BlockedReasonBreakdown(BaseModel):
    model_config = ConfigDict(frozen=True)

    blocked_reason: str
    count: int


class ProviderUsageBreakdown(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider_used: str
    model: str
    requests: int
    total_tokens: int
    cost_usd: float
    saved_usd: float
    avg_latency_ms: float


class RequestLogItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, frozen=True)

    id: str
    request_id: str
    project_id: str | None
    session_id: str | None
    model: str
    provider_used: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    cache_hit: bool
    cache_tier: str
    similarity_score: float | None
    latency_ms: float
    cost_usd: float
    saved_usd: float
    blocked_reason: str | None
    status_code: int
    created_at: datetime


class CircuitBreakerEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, frozen=True)

    id: str
    provider_name: str
    previous_state: str
    new_state: str
    failure_count: int
    reason: str
    triggered_at: datetime


class ProviderCircuitStatusResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider_name: str
    state: str
    requests: int
    error_count: int
    avg_latency_ms: float
    last_reason: str | None
    last_transition_at: datetime | None


class CircuitBreakerOverviewResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    providers: list[ProviderCircuitStatusResponse]
    events: list[CircuitBreakerEventResponse]


class HighValueEventResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    severity: Literal["error", "success", "warning", "primary"]
    message: str
    blocked_reason: str | None
    cache_tier: str
    provider_used: str
    latency_ms: float
    saved_usd: float
    created_at: datetime


class GatewayPolicyConfigResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    semantic_similarity_threshold: float
    loop_detection_window: int
    circuit_breaker_failure_threshold: int
    circuit_breaker_recovery_seconds: int
    exact_cache_ttl_seconds: int
    default_rate_limit_capacity: int
    default_rate_limit_refill_per_sec: float
    allow_dev_passthrough_auth: bool


def _format_bucket_start(ts: datetime, bucket: Literal["hour", "day"]) -> str:
    utc_ts = ts.astimezone(UTC) if ts.tzinfo is not None else ts.replace(tzinfo=UTC)
    if bucket == "day":
        truncated = utc_ts.replace(hour=0, minute=0, second=0, microsecond=0)
    else:
        truncated = utc_ts.replace(minute=0, second=0, microsecond=0)
    return truncated.isoformat().replace("+00:00", "Z")


@router.get("/summary", response_model=AnalyticsSummaryResponse)
async def get_analytics_summary(
    project_id: str | None = Query(default=None),
    hours: int | None = Query(default=None, ge=1, le=2160),
    db: AsyncSession = Depends(get_db_session),
) -> AnalyticsSummaryResponse:
    """Return aggregated gateway usage, cache hit rate, latency, and cost savings."""
    stmt = select(
        func.count(RequestLog.id).label("total_requests"),
        func.coalesce(
            func.sum(case((RequestLog.cache_hit.is_(True), 1), else_=0)),
            0,
        ).label("cache_hits"),
        func.coalesce(func.sum(RequestLog.total_tokens), 0).label("total_tokens"),
        func.coalesce(func.sum(RequestLog.cost_usd), 0.0).label("total_cost_usd"),
        func.coalesce(func.sum(RequestLog.saved_usd), 0.0).label("total_saved_usd"),
        func.coalesce(func.avg(RequestLog.latency_ms), 0.0).label("avg_latency_ms"),
        func.coalesce(
            func.sum(case((RequestLog.blocked_reason.is_not(None), 1), else_=0)),
            0,
        ).label("blocked_requests"),
    )
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)
    if hours is not None:
        cutoff = datetime.now(UTC) - timedelta(hours=hours)
        stmt = stmt.where(RequestLog.created_at >= cutoff)

    row = (await db.execute(stmt)).one()
    total_requests = int(row.total_requests or 0)
    cache_hits = int(row.cache_hits or 0)
    cache_hit_rate = (cache_hits / total_requests) if total_requests > 0 else 0.0

    return AnalyticsSummaryResponse(
        total_requests=total_requests,
        cache_hits=cache_hits,
        cache_hit_rate=round(cache_hit_rate, 4),
        total_tokens=int(row.total_tokens or 0),
        total_cost_usd=round(float(row.total_cost_usd or 0.0), 6),
        total_saved_usd=round(float(row.total_saved_usd or 0.0), 6),
        avg_latency_ms=round(float(row.avg_latency_ms or 0.0), 3),
        blocked_requests=int(row.blocked_requests or 0),
    )


@router.get("/timeseries", response_model=list[AnalyticsTimeseriesPoint])
async def get_analytics_timeseries(
    project_id: str | None = Query(default=None),
    bucket: Literal["hour", "day"] = Query(default="hour"),
    hours: int = Query(default=24, ge=1, le=2160),
    db: AsyncSession = Depends(get_db_session),
) -> list[AnalyticsTimeseriesPoint]:
    """Return hourly or daily time-series spend, cache hits, and blocked request metrics."""
    cutoff = datetime.now(UTC) - timedelta(hours=hours)
    stmt = (
        select(RequestLog)
        .where(RequestLog.created_at >= cutoff)
        .order_by(RequestLog.created_at.asc())
    )
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)

    logs = (await db.execute(stmt)).scalars().all()
    grouped: dict[str, dict[str, float]] = defaultdict(
        lambda: {
            "requests": 0,
            "cache_hits": 0,
            "blocked_requests": 0,
            "total_tokens": 0,
            "cost_usd": 0.0,
            "saved_usd": 0.0,
            "latency_sum": 0.0,
        }
    )

    for entry in logs:
        key = _format_bucket_start(entry.created_at, bucket)
        agg = grouped[key]
        agg["requests"] += 1
        if entry.cache_hit:
            agg["cache_hits"] += 1
        if entry.blocked_reason is not None:
            agg["blocked_requests"] += 1
        agg["total_tokens"] += int(entry.total_tokens)
        agg["cost_usd"] += float(entry.cost_usd)
        agg["saved_usd"] += float(entry.saved_usd)
        agg["latency_sum"] += float(entry.latency_ms)

    points: list[AnalyticsTimeseriesPoint] = []
    for bucket_start in sorted(grouped.keys()):
        agg = grouped[bucket_start]
        reqs = int(agg["requests"])
        points.append(
            AnalyticsTimeseriesPoint(
                bucket_start=bucket_start,
                requests=reqs,
                cache_hits=int(agg["cache_hits"]),
                blocked_requests=int(agg["blocked_requests"]),
                total_tokens=int(agg["total_tokens"]),
                cost_usd=round(agg["cost_usd"], 6),
                saved_usd=round(agg["saved_usd"], 6),
                avg_latency_ms=round(agg["latency_sum"] / reqs, 3) if reqs > 0 else 0.0,
            )
        )
    return points


@router.get("/blocked", response_model=list[BlockedReasonBreakdown])
async def get_blocked_breakdown(
    project_id: str | None = Query(default=None),
    hours: int | None = Query(default=None, ge=1, le=2160),
    db: AsyncSession = Depends(get_db_session),
) -> list[BlockedReasonBreakdown]:
    """Return request counts grouped by blocked_reason (rate limits, loops, injection, budget)."""
    stmt = (
        select(
            RequestLog.blocked_reason.label("blocked_reason"),
            func.count(RequestLog.id).label("count"),
        )
        .where(RequestLog.blocked_reason.is_not(None))
        .group_by(RequestLog.blocked_reason)
        .order_by(func.count(RequestLog.id).desc())
    )
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)
    if hours is not None:
        cutoff = datetime.now(UTC) - timedelta(hours=hours)
        stmt = stmt.where(RequestLog.created_at >= cutoff)

    rows = (await db.execute(stmt)).all()
    return [
        BlockedReasonBreakdown(blocked_reason=str(row.blocked_reason), count=int(row.count))
        for row in rows
    ]


@router.get("/providers", response_model=list[ProviderUsageBreakdown])
async def get_provider_breakdown(
    project_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db_session),
) -> list[ProviderUsageBreakdown]:
    """Return aggregated request, token, cost, and savings breakdown by provider and model."""
    stmt = (
        select(
            RequestLog.provider_used.label("provider_used"),
            RequestLog.model.label("model"),
            func.count(RequestLog.id).label("requests"),
            func.coalesce(func.sum(RequestLog.total_tokens), 0).label("total_tokens"),
            func.coalesce(func.sum(RequestLog.cost_usd), 0.0).label("cost_usd"),
            func.coalesce(func.sum(RequestLog.saved_usd), 0.0).label("saved_usd"),
            func.coalesce(func.avg(RequestLog.latency_ms), 0.0).label("avg_latency_ms"),
        )
        .group_by(RequestLog.provider_used, RequestLog.model)
        .order_by(func.count(RequestLog.id).desc())
    )
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)

    rows = (await db.execute(stmt)).all()
    return [
        ProviderUsageBreakdown(
            provider_used=str(row.provider_used),
            model=str(row.model),
            requests=int(row.requests or 0),
            total_tokens=int(row.total_tokens or 0),
            cost_usd=round(float(row.cost_usd or 0.0), 6),
            saved_usd=round(float(row.saved_usd or 0.0), 6),
            avg_latency_ms=round(float(row.avg_latency_ms or 0.0), 3),
        )
        for row in rows
    ]


@router.get("/logs", response_model=list[RequestLogItemResponse])
async def get_request_logs(
    project_id: str | None = Query(default=None),
    hours: int | None = Query(default=None, ge=1, le=2160),
    outcome: Literal["all", "hit", "miss", "loop", "inject", "failover"] = Query(default="all"),
    search: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: AsyncSession = Depends(get_db_session),
) -> list[RequestLogItemResponse]:
    """Return live RequestLog entries filtered by project, window, outcome, and search."""
    stmt = select(RequestLog).order_by(RequestLog.created_at.desc())
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)
    if hours is not None:
        cutoff = datetime.now(UTC) - timedelta(hours=hours)
        stmt = stmt.where(RequestLog.created_at >= cutoff)

    rows = (await db.execute(stmt)).scalars().all()
    query = search.strip().lower() if search else ""

    filtered: list[RequestLogItemResponse] = []
    for entry in rows:
        reason = (entry.blocked_reason or "").lower()
        if outcome == "hit" and not entry.cache_hit:
            continue
        if outcome == "miss" and (entry.cache_hit or entry.blocked_reason is not None):
            continue
        if outcome == "loop" and "loop" not in reason:
            continue
        if outcome == "inject" and "inject" not in reason:
            continue
        if outcome == "failover" and entry.provider_used != "fallback_provider":
            continue

        if query:
            haystack = " ".join(
                [
                    entry.request_id,
                    entry.session_id or "",
                    entry.model,
                    entry.provider_used,
                    entry.blocked_reason or "",
                ]
            ).lower()
            if query not in haystack:
                continue

        filtered.append(RequestLogItemResponse.model_validate(entry))
        if len(filtered) >= limit:
            break

    return filtered


@router.get("/circuit-breakers", response_model=CircuitBreakerOverviewResponse)
async def get_circuit_breaker_overview(
    project_id: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db_session),
) -> CircuitBreakerOverviewResponse:
    """Return live provider circuit breaker states, metrics, and transition events."""
    settings = get_settings()

    events_stmt = select(CircuitBreakerEvent).order_by(CircuitBreakerEvent.triggered_at.desc())
    if project_id is not None:
        events_stmt = events_stmt.where(CircuitBreakerEvent.project_id == project_id)
    event_rows = (await db.execute(events_stmt)).scalars().all()

    logs_stmt = select(RequestLog)
    if project_id is not None:
        logs_stmt = logs_stmt.where(RequestLog.project_id == project_id)
    log_rows = (await db.execute(logs_stmt)).scalars().all()

    latest_event_by_provider: dict[str, CircuitBreakerEvent] = {}
    for ev in event_rows:
        if ev.provider_name not in latest_event_by_provider:
            latest_event_by_provider[ev.provider_name] = ev

    stats_by_provider: dict[str, dict[str, float]] = defaultdict(
        lambda: {"requests": 0, "errors": 0, "latency_sum": 0.0}
    )
    for log in log_rows:
        bucket = stats_by_provider[log.provider_used]
        bucket["requests"] += 1
        bucket["latency_sum"] += float(log.latency_ms)
        if log.status_code >= 400:
            bucket["errors"] += 1

    configured_names = ["primary_mock_llm"]
    if settings.fallback_provider_url != settings.primary_provider_url:
        configured_names.append("fallback_provider")
    for name in list(latest_event_by_provider.keys()) + list(stats_by_provider.keys()):
        if name not in configured_names and name not in ("none", "cache"):
            configured_names.append(name)

    providers: list[ProviderCircuitStatusResponse] = []
    for name in configured_names:
        latest_ev = latest_event_by_provider.get(name)
        st = stats_by_provider.get(name)
        reqs = int(st["requests"]) if st else 0
        errs = int(st["errors"]) if st else 0
        avg_lat = round(st["latency_sum"] / reqs, 2) if (st and reqs > 0) else 0.0
        providers.append(
            ProviderCircuitStatusResponse(
                provider_name=name,
                state=latest_ev.new_state if latest_ev else "CLOSED",
                requests=reqs,
                error_count=errs,
                avg_latency_ms=avg_lat,
                last_reason=latest_ev.reason if latest_ev else None,
                last_transition_at=latest_ev.triggered_at if latest_ev else None,
            )
        )

    return CircuitBreakerOverviewResponse(
        providers=providers,
        events=[CircuitBreakerEventResponse.model_validate(ev) for ev in event_rows[:20]],
    )


@router.get("/events", response_model=list[HighValueEventResponse])
async def get_recent_high_value_events(
    project_id: str | None = Query(default=None),
    limit: int = Query(default=10, ge=1, le=50),
    db: AsyncSession = Depends(get_db_session),
) -> list[HighValueEventResponse]:
    """Return recent notable gateway events derived live from RequestLog."""
    stmt = select(RequestLog).order_by(RequestLog.created_at.desc())
    if project_id is not None:
        stmt = stmt.where(RequestLog.project_id == project_id)

    rows = (await db.execute(stmt)).scalars().all()
    events: list[HighValueEventResponse] = []
    for entry in rows[:limit]:
        if entry.blocked_reason:
            severity: Literal["error", "success", "warning", "primary"] = "error"
            msg = f"Blocked ({entry.blocked_reason}) — {entry.session_id or entry.request_id}"
        elif entry.cache_hit:
            severity = "success"
            sim_str = f"{entry.similarity_score:.2f} sim, " if entry.similarity_score is not None else ""
            msg = f"{entry.cache_tier.upper()} Cache Hit ({sim_str}{entry.latency_ms:.0f}ms)"
        elif entry.provider_used == "fallback_provider":
            severity = "primary"
            msg = f"Provider failover to {entry.provider_used} ({entry.latency_ms:.0f}ms)"
        else:
            severity = "primary"
            msg = f"Upstream {entry.provider_used} ({entry.model}, {entry.latency_ms:.0f}ms)"

        events.append(
            HighValueEventResponse(
                id=entry.id,
                severity=severity,
                message=msg,
                blocked_reason=entry.blocked_reason,
                cache_tier=entry.cache_tier,
                provider_used=entry.provider_used,
                latency_ms=round(float(entry.latency_ms), 2),
                saved_usd=round(float(entry.saved_usd), 6),
                created_at=entry.created_at,
            )
        )
    return events


@router.get("/policies", response_model=GatewayPolicyConfigResponse)
async def get_gateway_policies() -> GatewayPolicyConfigResponse:
    """Return active runtime gateway policy thresholds from Settings."""
    settings = get_settings()
    return GatewayPolicyConfigResponse(
        semantic_similarity_threshold=settings.semantic_similarity_threshold,
        loop_detection_window=settings.loop_detection_window,
        circuit_breaker_failure_threshold=settings.circuit_breaker_failure_threshold,
        circuit_breaker_recovery_seconds=settings.circuit_breaker_recovery_seconds,
        exact_cache_ttl_seconds=settings.exact_cache_ttl_seconds,
        default_rate_limit_capacity=settings.default_rate_limit_capacity,
        default_rate_limit_refill_per_sec=settings.default_rate_limit_refill_per_sec,
        allow_dev_passthrough_auth=settings.allow_dev_passthrough_auth,
    )
