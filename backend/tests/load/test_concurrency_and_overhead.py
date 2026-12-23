"""200-concurrent request stress tests verifying NFR-01 (<50ms p95) & NFR-03 (0 leaked tokens)."""

from __future__ import annotations

import asyncio
import statistics
import subprocess
import sys
import time
from pathlib import Path
from unittest.mock import AsyncMock

import httpx
import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.cache.exact_cache import ExactCache  # noqa: E402
from app.cache.vector_index import SemanticVectorIndex  # noqa: E402
from app.config import Settings  # noqa: E402
from app.gateway import proxy as proxy_module  # noqa: E402
from app.gateway.providers import LLMProviderClient  # noqa: E402
from app.gateway.proxy import GatewayPipeline  # noqa: E402
from app.gateway.rate_limiter import TokenBucketRateLimiter  # noqa: E402
from app.main import create_app  # noqa: E402
from app.resilience.anomaly import CostAnomalyDetector  # noqa: E402
from app.resilience.circuit_breaker import CircuitBreaker  # noqa: E402
from app.resilience.loop_detector import SemanticLoopDetector  # noqa: E402
from app.security.auth import AuthService  # noqa: E402
from app.security.injection_guard import InjectionGuard  # noqa: E402
from app.security.pii_redactor import PIIRedactor  # noqa: E402
from mock_llm.server import app as mock_llm_app  # noqa: E402


def _build_load_test_app(
    *,
    capacity: int,
    refill_per_sec: float,
    http_client: httpx.AsyncClient,
):
    test_app = create_app()
    settings = Settings(
        default_rate_limit_capacity=capacity,
        default_rate_limit_refill_per_sec=refill_per_sec,
    )
    cb = CircuitBreaker()
    pipeline = GatewayPipeline(
        auth_service=AuthService(settings=settings),
        pii_redactor=PIIRedactor(),
        injection_guard=InjectionGuard(),
        rate_limiter=TokenBucketRateLimiter(capacity=capacity, refill_per_sec=refill_per_sec),
        loop_detector=SemanticLoopDetector(),
        exact_cache=ExactCache(),
        vector_index=SemanticVectorIndex(),
        anomaly_detector=CostAnomalyDetector(
            metrics_loader=lambda _pid: asyncio.sleep(0, result=None)
        ),
        circuit_breaker=cb,
        provider_client=LLMProviderClient(
            settings=settings, http_client=http_client, circuit_breaker=cb
        ),
    )
    test_app.state.gateway_pipeline = pipeline
    return test_app


async def test_200_concurrent_requests_zero_leaked_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """NFR-03: 200 concurrent requests against a 25-token bucket must allow exactly 25."""
    monkeypatch.setattr(proxy_module, "log_request_telemetry", AsyncMock())

    mock_transport = httpx.ASGITransport(app=mock_llm_app)
    async with httpx.AsyncClient(
        transport=mock_transport, base_url="http://localhost:8001"
    ) as mock_client:
        test_app = _build_load_test_app(
            capacity=25,
            refill_per_sec=0.0,
            http_client=mock_client,
        )
        gateway_transport = httpx.ASGITransport(app=test_app)
        async with httpx.AsyncClient(
            transport=gateway_transport, base_url="http://testserver"
        ) as client:

            async def send_one(idx: int) -> httpx.Response:
                return await client.post(
                    "/v1/chat/completions",
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "user", "content": f"Burst request {idx}"}],
                        "temperature": 0.0,
                    },
                )

            responses = await asyncio.gather(*(send_one(i) for i in range(200)))

    ok_count = sum(1 for r in responses if r.status_code == 200)
    limited = [r for r in responses if r.status_code == 429]
    other = [r.status_code for r in responses if r.status_code not in (200, 429)]

    assert other == [], f"Unexpected HTTP errors under 200-way concurrency: {other}"
    assert ok_count == 25, f"Expected exact bucket capacity 25, got {ok_count}"
    assert len(limited) == 175
    assert all("Retry-After" in r.headers for r in limited)


async def test_200_concurrent_cache_hits_p95_under_50ms(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """NFR-01: 200 concurrent cache-hit requests maintain p95 latency < 50ms."""
    monkeypatch.setattr(proxy_module, "log_request_telemetry", AsyncMock())

    mock_transport = httpx.ASGITransport(app=mock_llm_app)
    async with httpx.AsyncClient(
        transport=mock_transport, base_url="http://localhost:8001"
    ) as mock_client:
        test_app = _build_load_test_app(
            capacity=5000,
            refill_per_sec=1000.0,
            http_client=mock_client,
        )
        gateway_transport = httpx.ASGITransport(app=test_app)
        async with httpx.AsyncClient(
            transport=gateway_transport, base_url="http://testserver"
        ) as client:
            warm_payload = {
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": "Explain idempotency keys cleanly."}],
                "temperature": 0.0,
            }
            warm_resp = await client.post("/v1/chat/completions", json=warm_payload)
            assert warm_resp.status_code == 200

            async def hit_cache() -> tuple[int, bool, float]:
                start = time.perf_counter()
                resp = await client.post("/v1/chat/completions", json=warm_payload)
                elapsed_ms = (time.perf_counter() - start) * 1000.0
                meta = resp.json().get("tokenshield_meta", {})
                return (
                    resp.status_code,
                    bool(meta.get("cache_hit")),
                    float(meta.get("latency_ms", elapsed_ms)),
                )

            results = await asyncio.gather(*(hit_cache() for _ in range(200)))

    statuses = [r[0] for r in results]
    hits = [r[1] for r in results]
    latencies = sorted(r[2] for r in results)

    p50_ms = statistics.median(latencies)
    p95_idx = max(0, int(0.95 * len(latencies)) - 1)
    p95_ms = latencies[p95_idx]

    assert all(s == 200 for s in statuses)
    assert all(hits)
    assert p50_ms < 25.0
    assert p95_ms < 50.0, f"Cache-hit p95 latency {p95_ms:.2f}ms exceeded 50ms budget"


def test_locustfile_user_definition_is_valid() -> None:
    """Ensure Locust load test script imports cleanly in an isolated process without gevent side effects."""
    backend_dir = Path(__file__).resolve().parents[2]
    proc = subprocess.run(
        [
            sys.executable,
            "-c",
            (
                "from tests.load.locustfile import TokenShieldGatewayUser; "
                "assert hasattr(TokenShieldGatewayUser, 'chat_completion_cache_hit'); "
                "assert hasattr(TokenShieldGatewayUser, 'chat_completion_cache_miss'); "
                "assert len(TokenShieldGatewayUser.tasks) >= 2"
            ),
        ],
        cwd=str(backend_dir),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Locustfile import failed: {proc.stderr}"
