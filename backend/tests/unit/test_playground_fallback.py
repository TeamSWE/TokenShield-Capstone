"""Unit tests for hybrid Live Playground key resolution (BYOK -> .env -> Mock)."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from app.config import Settings, get_settings
from app.gateway.providers import LLMProviderClient
from app.saas.database import get_db_session
from app.saas.models import Project, ProviderCredential
from app.saas.routes_projects import router as projects_router
from app.schemas.gateway import ChatCompletionRequest, ChatMessage, GatewayContext
from app.security.crypto import encrypt_secret
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient


def _fake_completion_response(model: str, content: str) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "id": "chatcmpl-test",
            "created": 1735000000,
            "model": model,
            "choices": [
                {
                    "index": 0,
                    "message": {"role": "assistant", "content": content},
                    "finish_reason": "stop",
                }
            ],
            "usage": {"prompt_tokens": 6, "completion_tokens": 4, "total_tokens": 10},
        },
    )


@pytest.mark.asyncio
async def test_byok_takes_priority_over_env_key() -> None:
    byok_secret = "sk-byok-priority-secret-9999"
    env_secret = "AIza-env-demo-secret-1111"
    cred = ProviderCredential(
        id="cred-openai-1",
        project_id="proj-1",
        provider="openai",
        display_name="OpenAI BYOK",
        encrypted_api_key=encrypt_secret(byok_secret),
        key_hint="sk-••••9999",
        base_url="https://api.openai.com",
        default_model="gpt-4o-mini",
        priority=1,
        is_active=True,
    )

    seen_auth: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_auth.append(request.headers.get("authorization"))
        return _fake_completion_response("gpt-4o-mini", "served by BYOK")

    async def _load_creds(_pid: str) -> list[ProviderCredential]:
        return [cred]

    client = LLMProviderClient(
        settings=Settings(
            allow_env_provider_fallback=True,
            gemini_api_key=env_secret,
            playground_default_provider="gemini",
        ),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        credential_loader=_load_creds,
    )

    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="Hello"),),
        )
    ).model_copy(update={"project_id": "proj-1"})

    resp = await client.complete(ctx)
    assert resp.tokenshield_meta.key_source == "byok"
    assert resp.tokenshield_meta.provider_used == "openai"
    assert seen_auth == [f"Bearer {byok_secret}"]
    assert byok_secret not in resp.model_dump_json()
    assert env_secret not in resp.model_dump_json()


@pytest.mark.asyncio
async def test_env_demo_key_used_when_no_byok_and_respects_rate_limit() -> None:
    env_secret = "AIza-env-demo-secret-2222"
    seen_urls: list[str] = []
    seen_auth: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        seen_auth.append(request.headers.get("authorization"))
        return _fake_completion_response("gemini-2.0-flash", "served by env demo")

    async def _no_creds(_pid: str) -> list[ProviderCredential]:
        return []

    client = LLMProviderClient(
        settings=Settings(
            allow_env_provider_fallback=True,
            gemini_api_key=env_secret,
            playground_default_provider="gemini",
            playground_rate_limit_per_min=1,
        ),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        credential_loader=_no_creds,
    )

    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="Hello demo"),),
        )
    ).model_copy(update={"project_id": "proj-rate-limit-test"})

    resp = await client.complete(ctx)
    assert resp.tokenshield_meta.key_source == "env_demo"
    assert resp.tokenshield_meta.provider_used == "gemini"
    assert seen_auth == [f"Bearer {env_secret}"]
    assert "generativelanguage.googleapis.com" in seen_urls[0]
    assert env_secret not in resp.model_dump_json()

    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc_info:
        await client.complete(ctx)
    assert exc_info.value.status_code == 429


@pytest.mark.asyncio
async def test_mock_fallback_runs_when_neither_byok_nor_env_exists() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return _fake_completion_response("mock-gpt", "served by mock_llm")

    async def _no_creds(_pid: str) -> list[ProviderCredential]:
        return []

    client = LLMProviderClient(
        settings=Settings(
            allow_env_provider_fallback=True,
            gemini_api_key=None,
            openai_api_key=None,
            primary_provider_url="http://mock.local:8001",
            fallback_provider_url="http://mock.local:8001",
        ),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        credential_loader=_no_creds,
    )

    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="mock-gpt",
            messages=(ChatMessage(role="user", content="Hello mock"),),
        )
    ).model_copy(update={"project_id": "proj-mock"})

    resp = await client.complete(ctx)
    assert resp.tokenshield_meta.key_source == "mock"
    assert resp.tokenshield_meta.provider_used == "primary_mock_llm"


@pytest.mark.asyncio
async def test_playground_status_endpoint_never_leaks_keys(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret_env_gemini = "AIza-secret-should-never-appear-in-status"
    monkeypatch.setenv("GEMINI_API_KEY", secret_env_gemini)
    monkeypatch.setenv("ALLOW_ENV_PROVIDER_FALLBACK", "true")
    monkeypatch.setenv("PLAYGROUND_DEFAULT_PROVIDER", "gemini")
    get_settings.cache_clear()

    project = Project(
        id="proj-status-1",
        org_id="org-1",
        name="Status Demo",
        monthly_budget_usd=100.0,
        rate_limit_rpm=60,
    )

    class _StatusDB:
        async def get(self, model: type[Any], ident: str) -> Any:
            return project if model is Project and ident == "proj-status-1" else None

        async def execute(self, _stmt: Any) -> Any:
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: []))

    app = FastAPI()
    app.include_router(projects_router)

    async def _override_db():
        yield _StatusDB()

    app.dependency_overrides[get_db_session] = _override_db

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            res = await client.get("/api/v1/projects/proj-status-1/playground-status")
            assert res.status_code == 200
            data = res.json()
            assert data["has_byok"] is False
            assert data["available_env_providers"] == ["gemini"]
            assert data["default_provider"] == "gemini"
            assert data["active_source"] == "env_demo"
            assert secret_env_gemini not in res.text
    finally:
        get_settings.cache_clear()
