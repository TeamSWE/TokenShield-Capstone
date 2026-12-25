"""Upstream LLM Provider Client, BYOK Adapters & Failover Routing (Sub-Group 1)."""

from __future__ import annotations

import logging
import time
from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select

from app.config import Settings, get_settings
from app.resilience.circuit_breaker import CircuitBreaker
from app.saas.database import DatabaseManager, get_db_manager
from app.saas.models import ProviderCredential
from app.schemas.gateway import (
    ChatChoice,
    ChatCompletionResponse,
    ChatMessage,
    GatewayContext,
    TokenShieldMeta,
    UsageInfo,
)
from app.security.crypto import decrypt_secret

logger = logging.getLogger(__name__)

# Simple deterministic pricing table ($ per 1K tokens) for baseline cost accounting
_MODEL_PRICE_PER_1K_USD: dict[str, tuple[float, float]] = {
    "gpt-4o-mini": (0.00015, 0.00060),
    "gpt-4o": (0.00250, 0.01000),
    "gemini-2.0-flash": (0.00010, 0.00040),
    "gemini-1.5-flash": (0.000075, 0.00030),
    "llama3": (0.0, 0.0),
    "mock-gpt": (0.00015, 0.00060),
}
_DEFAULT_PRICE_PER_1K_USD = (0.00050, 0.00150)


@dataclass(frozen=True)
class _ResolvedTarget:
    """Resolved upstream HTTP target and metadata for a single provider attempt."""

    breaker_key: str
    provider_used: str
    url: str
    headers: dict[str, str]
    model: str


def estimate_cost_usd(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate completion cost in USD from model token pricing."""
    in_price, out_price = _MODEL_PRICE_PER_1K_USD.get(model, _DEFAULT_PRICE_PER_1K_USD)
    return round((prompt_tokens / 1000.0) * in_price + (completion_tokens / 1000.0) * out_price, 8)


def _infer_provider_from_model(model: str) -> str | None:
    lower = model.lower()
    if lower.startswith(("gpt-", "o1", "o3", "o4")):
        return "openai"
    if lower.startswith("gemini"):
        return "gemini"
    if lower.startswith(("llama", "mistral", "qwen", "deepseek", "phi", "ollama")):
        return "ollama"
    if lower.startswith("mock"):
        return "mock"
    return None


def _select_model_for_provider(requested_model: str, provider: str, default_model: str) -> str:
    if requested_model.lower() == "auto":
        return default_model or requested_model
    inferred = _infer_provider_from_model(requested_model)
    if inferred is None or inferred == provider or provider == "mock":
        return requested_model
    return default_model or requested_model


def _order_credentials(
    credentials: Sequence[ProviderCredential],
    preferred_provider: str | None,
    requested_model: str,
) -> list[ProviderCredential]:
    """Order active credentials by explicit preference or model match, then priority ASC."""
    target_provider = (
        preferred_provider.strip().lower()
        if preferred_provider and preferred_provider.strip().lower() not in {"", "auto"}
        else _infer_provider_from_model(requested_model)
    )
    if not target_provider:
        return list(credentials)

    prioritized = [c for c in credentials if c.provider.lower() == target_provider]
    fallbacks = [c for c in credentials if c.provider.lower() != target_provider]
    return [*prioritized, *fallbacks]


class LLMProviderClient:
    """Forwards cache-miss requests to BYOK or configured upstream providers (FR-GW-03)."""

    def __init__(
        self,
        settings: Settings | None = None,
        http_client: httpx.AsyncClient | None = None,
        circuit_breaker: CircuitBreaker | None = None,
        db_manager: DatabaseManager | None = None,
        credential_loader: Callable[[str], Awaitable[Sequence[ProviderCredential]]] | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._http_client = http_client
        self._db_manager = db_manager
        self._credential_loader = credential_loader
        self.circuit_breaker = circuit_breaker or CircuitBreaker(
            failure_threshold=self.settings.circuit_breaker_failure_threshold,
            recovery_seconds=self.settings.circuit_breaker_recovery_seconds,
        )

    def _provider_candidates(self) -> list[tuple[str, str]]:
        candidates = [("primary_mock_llm", self.settings.primary_provider_url)]
        if self.settings.fallback_provider_url != self.settings.primary_provider_url:
            candidates.append(("fallback_provider", self.settings.fallback_provider_url))
        return candidates

    async def _load_project_credentials(self, project_id: str | None) -> list[ProviderCredential]:
        if not project_id:
            return []
        if self._credential_loader is not None:
            return list(await self._credential_loader(project_id))
        try:
            manager = self._db_manager or get_db_manager()
            async with manager.session_factory() as session:
                stmt = (
                    select(ProviderCredential)
                    .where(
                        ProviderCredential.project_id == project_id,
                        ProviderCredential.is_active.is_(True),
                    )
                    .order_by(ProviderCredential.priority.asc(), ProviderCredential.created_at.asc())
                )
                result = await session.execute(stmt)
                return list(result.scalars().all())
        except Exception as exc:
            logger.debug("BYOK credential lookup skipped (%s): %s", project_id, exc)
            return []

    def _build_byok_target(
        self,
        cred: ProviderCredential,
        ctx: GatewayContext,
        forward_headers: dict[str, str],
    ) -> _ResolvedTarget:
        provider = cred.provider.lower()
        base = (cred.base_url or "").strip().rstrip("/")
        headers = dict(forward_headers)
        model = _select_model_for_provider(ctx.request.model, provider, cred.default_model)

        if cred.encrypted_api_key:
            plaintext_key = decrypt_secret(cred.encrypted_api_key)
            headers["Authorization"] = f"Bearer {plaintext_key}"

        if provider == "openai":
            url = f"{base or 'https://api.openai.com'}/v1/chat/completions"
        elif provider == "gemini":
            url = f"{base or 'https://generativelanguage.googleapis.com/v1beta/openai'}/chat/completions"
        elif provider == "ollama":
            url = f"{base or 'http://localhost:11434'}/v1/chat/completions"
        else:
            url = f"{base or self.settings.mock_llm_url.rstrip('/')}/v1/chat/completions"

        return _ResolvedTarget(
            breaker_key=f"{provider}:{cred.id}",
            provider_used=provider,
            url=url,
            headers=headers,
            model=model,
        )

    async def complete(self, ctx: GatewayContext) -> ChatCompletionResponse:
        """Dispatch request to the first healthy BYOK or fallback upstream provider."""
        base_messages = [
            {"role": m.role, "content": m.content, **({"name": m.name} if m.name else {})}
            for m in (ctx.sanitized_messages or ctx.request.messages)
        ]

        forward_headers = {
            k: v for k, v in ctx.extra_headers.items() if k.lower() in {"x-mock-mode", "x-mock-latency-ms"}
        }
        preferred_provider = next(
            (v for k, v in ctx.extra_headers.items() if k.lower() == "x-preferred-provider"),
            None,
        )

        credentials = await self._load_project_credentials(ctx.project_id)
        targets: list[_ResolvedTarget] = []

        if credentials:
            ordered = _order_credentials(credentials, preferred_provider, ctx.request.model)
            for cred in ordered:
                try:
                    targets.append(self._build_byok_target(cred, ctx, forward_headers))
                except ValueError as exc:
                    logger.warning("Skipping BYOK credential %s (%s): %s", cred.id, cred.provider, exc)
        if not targets and self.settings.allow_env_provider_fallback:
            for provider_name, base_url in self._provider_candidates():
                targets.append(
                    _ResolvedTarget(
                        breaker_key=provider_name,
                        provider_used=provider_name,
                        url=f"{base_url.rstrip('/')}/v1/chat/completions",
                        headers=dict(forward_headers),
                        model=ctx.request.model,
                    )
                )

        if not targets:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="No active upstream LLM providers configured for this project.",
            )

        last_error: Exception | None = None
        for target in targets:
            if not await self.circuit_breaker.allow_request(target.breaker_key):
                continue

            payload: dict[str, Any] = {
                "model": target.model,
                "messages": base_messages,
                "temperature": ctx.request.temperature,
                "stream": False,
            }
            if ctx.request.max_tokens is not None:
                payload["max_tokens"] = ctx.request.max_tokens

            try:
                raw_data = await self._post_completion(target.url, payload, target.headers)
                await self.circuit_breaker.record_success(target.breaker_key)
                return self._build_response(ctx, raw_data, target.provider_used)
            except httpx.HTTPStatusError as exc:
                await self.circuit_breaker.record_failure(
                    target.breaker_key, exc.response.status_code
                )
                last_error = exc
            except httpx.HTTPError as exc:
                await self.circuit_breaker.record_failure(
                    target.breaker_key, status.HTTP_502_BAD_GATEWAY
                )
                last_error = exc

        if isinstance(last_error, httpx.HTTPStatusError):
            raise HTTPException(
                status_code=last_error.response.status_code,
                detail=f"Upstream provider error: {last_error.response.text}",
            ) from last_error

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="All upstream LLM providers are unavailable or circuit-broken.",
        )

    async def _post_completion(
        self,
        url: str,
        payload: dict[str, Any],
        headers: dict[str, str],
    ) -> dict[str, Any]:
        if self._http_client is not None:
            resp = await self._http_client.post(
                url,
                json=payload,
                headers=headers,
                timeout=self.settings.provider_timeout_seconds,
            )
            resp.raise_for_status()
            return resp.json()

        async with httpx.AsyncClient(timeout=self.settings.provider_timeout_seconds) as client:
            resp = await client.post(url, json=payload, headers=headers)
            resp.raise_for_status()
            return resp.json()

    @staticmethod
    def _build_response(
        ctx: GatewayContext,
        raw: dict[str, Any],
        provider_name: str,
    ) -> ChatCompletionResponse:
        elapsed_ms = round((time.perf_counter() - ctx.started_at_perf) * 1000.0, 3)
        usage_raw = raw.get("usage", {})
        usage = UsageInfo(
            prompt_tokens=int(usage_raw.get("prompt_tokens", 0)),
            completion_tokens=int(usage_raw.get("completion_tokens", 0)),
            total_tokens=int(usage_raw.get("total_tokens", 0)),
        )
        choices = tuple(
            ChatChoice(
                index=int(c.get("index", idx)),
                message=ChatMessage(
                    role=c["message"]["role"],
                    content=c["message"]["content"],
                    name=c["message"].get("name"),
                ),
                finish_reason=c.get("finish_reason", "stop"),
            )
            for idx, c in enumerate(raw.get("choices", []))
        )
        model_name = str(raw.get("model", ctx.request.model))
        cost_usd = estimate_cost_usd(model_name, usage.prompt_tokens, usage.completion_tokens)

        return ChatCompletionResponse(
            id=str(raw.get("id", f"chatcmpl-{ctx.request_id}")),
            created=int(raw.get("created", int(time.time()))),
            model=model_name,
            choices=choices,
            usage=usage,
            tokenshield_meta=TokenShieldMeta(
                cache_hit=False,
                cache_tier="none",
                similarity_score=None,
                latency_ms=elapsed_ms,
                cost_usd=cost_usd,
                saved_usd=0.0,
                blocked_reason=ctx.blocked_reason,
                provider_used=provider_name,
            ),
        )
