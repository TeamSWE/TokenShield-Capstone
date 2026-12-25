"""Unit tests for Render 512MB RAM readiness, UptimeRobot /ping, Neon URL, and CORS."""

from __future__ import annotations

import httpx
import numpy as np
import pytest
from app.cache.vector_index import SemanticVectorIndex
from app.config import Settings
from app.main import create_app
from app.saas.database import normalize_database_url
from app.schemas.gateway import ChatCompletionRequest, ChatMessage, GatewayContext
from fastapi.testclient import TestClient


def test_ping_get_and_head_zero_overhead() -> None:
    app = create_app()
    # Intentionally use TestClient without entering lifespan so DB/Redis are never touched.
    client = TestClient(app)

    get_resp = client.get("/ping")
    assert get_resp.status_code == 200
    body = get_resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "tokenshield-gateway"
    assert isinstance(body["uptime_seconds"], int)
    assert body["uptime_seconds"] >= 0

    head_resp = client.head("/ping")
    assert head_resp.status_code == 200


def test_normalize_database_url_for_neon_asyncpg() -> None:
    neon_url = (
        "postgres://user:pass@ep-cool-rain-12345.us-east-2.aws.neon.tech/neondb"
        "?sslmode=require&channel_binding=require"
    )
    clean_url, connect_args = normalize_database_url(neon_url)
    assert clean_url.startswith("postgresql+asyncpg://user:pass@ep-cool-rain-12345")
    assert "sslmode" not in clean_url
    assert "channel_binding" not in clean_url
    assert connect_args == {"ssl": "require"}


def test_settings_parses_comma_separated_cors_origins() -> None:
    settings = Settings(
        cors_origins="http://localhost:3000, https://kella.vercel.app ",  # type: ignore[arg-type]
    )
    assert settings.cors_origins == ["http://localhost:3000", "https://kella.vercel.app"]


@pytest.mark.asyncio
async def test_gemini_and_lightweight_embedding_backends() -> None:
    called_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        called_urls.append(str(request.url))
        vec = [0.1] * 384
        return httpx.Response(200, json={"embedding": {"values": vec}})

    gemini_index = SemanticVectorIndex(
        embedding_backend="gemini",
        gemini_api_key="AIza-test-key",
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )
    ctx = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="Hello Gemini embeddings"),),
        )
    )
    res_ctx = await gemini_index.lookup(ctx)
    # No entries yet -> miss, but embedding should be populated or fallback cleanly
    assert res_ctx.cache_hit is False

    vec = await gemini_index._encode_async("Hello Gemini embeddings")
    assert isinstance(vec, np.ndarray)
    assert vec.shape == (384,)
    assert any("text-embedding-004:embedContent" in u for u in called_urls)

    lightweight_index = SemanticVectorIndex(embedding_backend="lightweight")
    lw_vec = lightweight_index.encode("Hello lightweight embeddings")
    assert lw_vec.shape == (384,)
    assert pytest.approx(float(np.linalg.norm(lw_vec)), abs=1e-4) == 1.0


@pytest.mark.asyncio
async def test_vector_index_pure_numpy_fallback_when_hnswlib_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import app.cache.vector_index as vi

    monkeypatch.setattr(vi, "hnswlib", None)
    index = SemanticVectorIndex(embedding_backend="lightweight", similarity_threshold=0.80)
    from app.schemas.gateway import (
        ChatChoice,
        ChatCompletionResponse,
        TokenShieldMeta,
        UsageInfo,
    )

    ctx1 = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="What is TokenShield?"),),
        )
    ).model_copy(update={"prompt_text": "What is TokenShield?"})

    resp1 = ChatCompletionResponse(
        id="chatcmpl-1",
        created=1735000000,
        model="gpt-4o-mini",
        choices=(ChatChoice(index=0, message=ChatMessage(role="assistant", content="An AI gateway")),),
        usage=UsageInfo(prompt_tokens=5, completion_tokens=3, total_tokens=8),
        tokenshield_meta=TokenShieldMeta(provider_used="mock"),
    )
    await index.store(ctx1, resp1)

    ctx2 = GatewayContext.from_request(
        ChatCompletionRequest(
            model="gpt-4o-mini",
            messages=(ChatMessage(role="user", content="What is TokenShield?"),),
        )
    ).model_copy(update={"prompt_text": "What is TokenShield?"})

    hit_ctx = await index.lookup(ctx2)
    assert hit_ctx.cache_hit is True
    assert hit_ctx.cache_tier == "semantic"
