"""Targeted unit tests reinforcing CI quality gate coverage across core app lifecycle (Issue #11)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock

import httpx
import pytest
from app.main import create_app, lifespan
from app.saas.database import DatabaseManager, get_db_session, log_request_telemetry
from app.schemas.gateway import (
    ChatChoice,
    ChatCompletionRequest,
    ChatCompletionResponse,
    ChatMessage,
    GatewayContext,
    TokenShieldMeta,
    UsageInfo,
)


def _sample_ctx_and_response() -> tuple[GatewayContext, ChatCompletionResponse]:
    req = ChatCompletionRequest(
        model="gpt-4o-mini",
        messages=(ChatMessage(role="user", content="hello"),),
    )
    ctx = GatewayContext.from_request(req).model_copy(
        update={"project_id": "proj-1", "api_key_id": "key-1"}
    )
    resp = ChatCompletionResponse(
        id="chatcmpl-test-1",
        created=1700000000,
        model="gpt-4o-mini",
        choices=(
            ChatChoice(
                index=0,
                message=ChatMessage(role="assistant", content="hi"),
            ),
        ),
        usage=UsageInfo(prompt_tokens=3, completion_tokens=2, total_tokens=5),
        tokenshield_meta=TokenShieldMeta(
            cache_hit=False,
            cache_tier="none",
            latency_ms=12.5,
            cost_usd=0.0001,
            saved_usd=0.0,
            provider_used="primary_mock_llm",
        ),
    )
    return ctx, resp


async def test_database_manager_health_and_dispose(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_engine = MagicMock()
    fake_conn = AsyncMock()

    @asynccontextmanager
    async def _connect_ok():
        yield fake_conn

    fake_engine.connect = _connect_ok
    fake_engine.dispose = AsyncMock()
    monkeypatch.setattr("app.saas.database.create_async_engine", lambda *_a, **_kw: fake_engine)

    mgr = DatabaseManager("postgresql+asyncpg://user:pass@localhost:5432/tokenshield")
    ok, detail = await mgr.check_health()
    assert ok is True
    assert detail == "ok"

    @asynccontextmanager
    async def _connect_fail():
        raise RuntimeError("db connection refused")
        yield  # pragma: no cover

    fake_engine.connect = _connect_fail
    ok_fail, detail_fail = await mgr.check_health()
    assert ok_fail is False
    assert "db connection refused" in detail_fail

    await mgr.dispose()
    fake_engine.dispose.assert_awaited_once()


async def test_log_request_telemetry_persists_and_degrades_gracefully() -> None:
    ctx, resp = _sample_ctx_and_response()
    fake_session = AsyncMock()
    fake_session.add = MagicMock()

    @asynccontextmanager
    async def _session_ok():
        yield fake_session

    fake_mgr = MagicMock()
    fake_mgr.session_factory = _session_ok

    await log_request_telemetry(ctx, resp, status_code=200, db_manager=fake_mgr)
    fake_session.add.assert_called_once()
    fake_session.commit.assert_awaited_once()

    @asynccontextmanager
    async def _session_fail():
        raise RuntimeError("table missing")
        yield  # pragma: no cover

    fake_mgr.session_factory = _session_fail
    await log_request_telemetry(ctx, resp, status_code=500, db_manager=fake_mgr)


async def test_get_db_session_yields_session(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_session = AsyncMock()

    @asynccontextmanager
    async def _session_ctx():
        yield fake_session

    fake_mgr = MagicMock()
    fake_mgr.session_factory = _session_ctx
    monkeypatch.setattr("app.saas.database.get_db_manager", lambda: fake_mgr)

    gen = get_db_session()
    yielded = await anext(gen)
    assert yielded is fake_session
    with pytest.raises(StopAsyncIteration):
        await anext(gen)


async def test_app_lifespan_initializes_and_disposes_clients(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_redis = AsyncMock()
    fake_db_mgr = MagicMock()
    fake_db_mgr.dispose = AsyncMock()

    monkeypatch.setattr("app.main.aioredis.from_url", lambda *_a, **_kw: fake_redis)
    monkeypatch.setattr("app.main.get_db_manager", lambda: fake_db_mgr)

    app = create_app()
    async with lifespan(app):
        assert isinstance(app.state.http_client, httpx.AsyncClient)
        assert app.state.redis_client is fake_redis

    fake_redis.aclose.assert_awaited_once()
    fake_db_mgr.dispose.assert_awaited_once()
