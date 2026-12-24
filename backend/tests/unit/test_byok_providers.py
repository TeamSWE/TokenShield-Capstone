"""Unit tests for BYOK crypto, Provider Vault API, and dynamic multi-provider failover."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from app.config import Settings
from app.gateway.providers import LLMProviderClient
from app.resilience.circuit_breaker import CircuitBreaker, CircuitState
from app.saas.database import get_db_session
from app.saas.models import Project, ProviderCredential
from app.saas.routes_providers import router as providers_router
from app.schemas.gateway import ChatCompletionRequest, ChatMessage, GatewayContext
from app.security.crypto import decrypt_secret, encrypt_secret, mask_secret
from cryptography.fernet import Fernet
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient


def test_encrypt_decrypt_round_trip_and_masking() -> None:
    key = Fernet.generate_key().decode("utf-8")
    openai_secret = "sk-proj-1234567890abcdef4a1b"
    gemini_secret = "AIzaSyDemoKeyValue123459x2F"

    cipher = encrypt_secret(openai_secret, key=key)
    assert cipher != openai_secret
    assert decrypt_secret(cipher, key=key) == openai_secret

    assert mask_secret(openai_secret) == "sk-••••4a1b"
    assert mask_secret(gemini_secret) == "AIza••••9x2F"
    assert mask_secret("short") == "••••rt"

    with pytest.raises(ValueError, match="Mismatched|Invalid BYOK ciphertext"):
        decrypt_secret(cipher, key=Fernet.generate_key().decode("utf-8"))


class _FakeVaultSession:
    """Minimal async session double supporting Project + ProviderCredential CRUD."""

    def __init__(self, projects: dict[str, Project]) -> None:
        self.projects = projects
        self.creds: dict[str, ProviderCredential] = {}
        self._counter = 0

    async def get(self, model: type[Any], ident: str) -> Any:
        if model is Project:
            return self.projects.get(ident)
        if model is ProviderCredential:
            return self.creds.get(ident)
        return None

    def add(self, obj: Any) -> None:
        if isinstance(obj, ProviderCredential):
            if not getattr(obj, "id", None):
                self._counter += 1
                obj.id = f"cred-{self._counter}"
            now = datetime.now(UTC)
            if not getattr(obj, "created_at", None):
                obj.created_at = now
            if not getattr(obj, "updated_at", None):
                obj.updated_at = now
            self.creds[obj.id] = obj

    async def commit(self) -> None:
        return None

    async def refresh(self, obj: Any) -> None:
        if isinstance(obj, ProviderCredential):
            obj.updated_at = datetime.now(UTC)

    async def delete(self, obj: Any) -> None:
        if isinstance(obj, ProviderCredential):
            self.creds.pop(obj.id, None)

    async def execute(self, stmt: Any) -> Any:
        rows = sorted(
            self.creds.values(),
            key=lambda c: (c.priority, c.created_at),
        )
        return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: rows))


@pytest.mark.asyncio
async def test_provider_vault_api_never_leaks_secrets() -> None:
    project = Project(
        id="proj-1",
        org_id="org-1",
        name="BYOK Demo",
        monthly_budget_usd=100.0,
        rate_limit_rpm=60,
    )
    fake_db = _FakeVaultSession({"proj-1": project})

    app = FastAPI()
    app.include_router(providers_router)

    async def _override_db():
        yield fake_db

    app.dependency_overrides[get_db_session] = _override_db

    plaintext_secret = "sk-live-secret-token-9876543210abcd"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        create_resp = await client.post(
            "/api/v1/projects/proj-1/providers",
            json={
                "provider": "openai",
                "display_name": "OpenAI Primary",
                "api_key": plaintext_secret,
                "default_model": "gpt-4o-mini",
                "priority": 1,
            },
        )
        assert create_resp.status_code == 201
        created_body = create_resp.json()
        assert created_body["key_hint"] == "sk-••••abcd"
        assert "encrypted_api_key" not in created_body
        assert "api_key" not in created_body
        assert plaintext_secret not in create_resp.text

        # Confirm stored record is encrypted, not plaintext
        stored = fake_db.creds[created_body["id"]]
        assert stored.encrypted_api_key is not None
        assert stored.encrypted_api_key != plaintext_secret
        assert decrypt_secret(stored.encrypted_api_key) == plaintext_secret

        list_resp = await client.get("/api/v1/projects/proj-1/providers")
        assert list_resp.status_code == 200
        assert len(list_resp.json()) == 1
        assert "encrypted_api_key" not in list_resp.text
        assert plaintext_secret not in list_resp.text

        patch_resp = await client.patch(
            f"/api/v1/projects/proj-1/providers/{created_body['id']}",
            json={"priority": 2, "is_active": False},
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["priority"] == 2
        assert patch_resp.json()["is_active"] is False

        del_resp = await client.delete(
            f"/api/v1/projects/proj-1/providers/{created_body['id']}"
        )
        assert del_resp.status_code == 204
        assert len(fake_db.creds) == 0


@pytest.mark.asyncio
async def test_dynamic_byok_failover_from_429_to_healthy_fallback() -> None:
    cred_primary = ProviderCredential(
        id="cred-mock-1",
        project_id="proj-1",
        provider="mock",
        display_name="Primary Mock (429)",
        encrypted_api_key=None,
        key_hint="local-no-key",
        base_url="http://mock-primary.local",
        default_model="mock-gpt",
        priority=1,
        is_active=True,
    )
    cred_fallback = ProviderCredential(
        id="cred-ollama-2",
        project_id="proj-1",
        provider="ollama",
        display_name="Fallback Ollama",
        encrypted_api_key=None,
        key_hint="local-no-key",
        base_url="http://ollama-fallback.local",
        default_model="llama3",
        priority=2,
        is_active=True,
    )

    seen_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_urls.append(str(request.url))
        if "mock-primary.local" in str(request.url):
            return httpx.Response(429, json={"error": "rate_limit_exceeded"})
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-ollama-ok",
                "created": 1735000000,
                "model": "llama3",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "Fallback succeeded"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
            },
        )

    async def _load_creds(_project_id: str) -> list[ProviderCredential]:
        return [cred_primary, cred_fallback]

    cb = CircuitBreaker(failure_threshold=1, recovery_seconds=30)
    client = LLMProviderClient(
        settings=Settings(allow_env_provider_fallback=False),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        circuit_breaker=cb,
        credential_loader=_load_creds,
    )

    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="auto",
            messages=(ChatMessage(role="user", content="Hello fallback"),),
        )
    ).model_copy(update={"project_id": "proj-1"})

    response = await client.complete(ctx)
    assert response.tokenshield_meta.provider_used == "ollama"
    assert response.choices[0].message.content == "Fallback succeeded"
    assert len(seen_urls) == 2
    assert await cb.get_state("mock:cred-mock-1") is CircuitState.OPEN
    assert await cb.get_state("ollama:cred-ollama-2") is CircuitState.CLOSED


@pytest.mark.asyncio
async def test_preferred_provider_header_prioritizes_matching_credential() -> None:
    openai_key = encrypt_secret("sk-test-openai-9999")
    cred_mock = ProviderCredential(
        id="cred-1",
        project_id="proj-1",
        provider="mock",
        display_name="Mock",
        encrypted_api_key=None,
        key_hint="local-no-key",
        base_url="http://mock.local",
        default_model="mock-gpt",
        priority=1,
        is_active=True,
    )
    cred_openai = ProviderCredential(
        id="cred-2",
        project_id="proj-1",
        provider="openai",
        display_name="OpenAI",
        encrypted_api_key=openai_key,
        key_hint="sk-••••9999",
        base_url="https://api.openai.com",
        default_model="gpt-4o-mini",
        priority=2,
        is_active=True,
    )

    captured_auth: list[str | None] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_auth.append(request.headers.get("authorization"))
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-openai-ok",
                "created": 1735000000,
                "model": "gpt-4o-mini",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "OpenAI selected"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 8, "completion_tokens": 4, "total_tokens": 12},
            },
        )

    async def _load_creds(_project_id: str) -> list[ProviderCredential]:
        return [cred_mock, cred_openai]

    client = LLMProviderClient(
        settings=Settings(allow_env_provider_fallback=False),
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        credential_loader=_load_creds,
    )

    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="Ping OpenAI"),),
        ),
        extra_headers={"X-Preferred-Provider": "openai"},
    ).model_copy(update={"project_id": "proj-1"})

    response = await client.complete(ctx)
    assert response.tokenshield_meta.provider_used == "openai"
    assert captured_auth == ["Bearer sk-test-openai-9999"]
