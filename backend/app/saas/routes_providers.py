"""BYOK Provider Vault REST API Routes (Encrypted per-project LLM provider credentials)."""

from __future__ import annotations

import time
from datetime import datetime
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.saas.database import get_db_session
from app.saas.models import Project, ProviderCredential
from app.security.crypto import decrypt_secret, encrypt_secret, mask_secret

router = APIRouter(prefix="/api/v1/projects/{project_id}/providers", tags=["BYOK Provider Vault"])

ProviderKind = Literal["openai", "gemini", "ollama", "mock"]

_DEFAULT_MODELS: dict[ProviderKind, str] = {
    "openai": "gpt-4o-mini",
    "gemini": "gemini-2.0-flash",
    "ollama": "llama3",
    "mock": "mock-gpt",
}

_KEY_REQUIRED_PROVIDERS = {"openai", "gemini"}


class ProviderCredentialCreateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: ProviderKind
    display_name: str = Field(min_length=1, max_length=120)
    api_key: str | None = Field(default=None, max_length=512)
    base_url: str | None = Field(default=None, max_length=512)
    default_model: str | None = Field(default=None, max_length=120)
    priority: int = Field(default=1, ge=1, le=100)
    is_active: bool = True


class ProviderCredentialUpdateRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    api_key: str | None = Field(default=None, max_length=512)
    base_url: str | None = Field(default=None, max_length=512)
    default_model: str | None = Field(default=None, min_length=1, max_length=120)
    priority: int | None = Field(default=None, ge=1, le=100)
    is_active: bool | None = None


class ProviderCredentialResponse(BaseModel):
    """Safe provider metadata response (never exposes encrypted_api_key or plaintext)."""

    model_config = ConfigDict(from_attributes=True, frozen=True)

    id: str
    project_id: str
    provider: str
    display_name: str
    key_hint: str
    base_url: str | None
    default_model: str
    priority: int
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ProviderTestResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    ok: bool
    latency_ms: float
    message: str


def _resolve_test_target(cred: ProviderCredential) -> tuple[str, dict[str, str], str]:
    """Build lightweight connectivity check URL, headers, and method target for a provider."""
    settings = get_settings()
    base = (cred.base_url or "").strip().rstrip("/")
    headers: dict[str, str] = {}

    if cred.encrypted_api_key:
        plaintext = decrypt_secret(cred.encrypted_api_key)
        headers["Authorization"] = f"Bearer {plaintext}"

    if cred.provider == "openai":
        root = base or "https://api.openai.com"
        return f"{root}/v1/models", headers, "get"
    if cred.provider == "gemini":
        root = base or "https://generativelanguage.googleapis.com/v1beta/openai"
        return f"{root}/models", headers, "get"
    if cred.provider == "ollama":
        root = base or "http://localhost:11434"
        return f"{root}/api/tags", headers, "get"

    # Mock LLM server supports POST /v1/chat/completions
    root = base or settings.mock_llm_url.rstrip("/")
    return f"{root}/v1/chat/completions", headers, "post_mock"


@router.get("", response_model=list[ProviderCredentialResponse])
async def list_provider_credentials(
    project_id: str,
    db: AsyncSession = Depends(get_db_session),
) -> list[ProviderCredentialResponse]:
    """Return all configured BYOK providers for a project ordered by priority ASC."""
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    stmt = (
        select(ProviderCredential)
        .where(ProviderCredential.project_id == project_id)
        .order_by(ProviderCredential.priority.asc(), ProviderCredential.created_at.asc())
    )
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return [ProviderCredentialResponse.model_validate(row) for row in rows]


@router.post("", response_model=ProviderCredentialResponse, status_code=status.HTTP_201_CREATED)
async def create_provider_credential(
    project_id: str,
    payload: ProviderCredentialCreateRequest,
    db: AsyncSession = Depends(get_db_session),
) -> ProviderCredentialResponse:
    """Encrypt and store a new BYOK provider credential for a project."""
    project = await db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    raw_key = (payload.api_key or "").strip()
    if payload.provider in _KEY_REQUIRED_PROVIDERS and not raw_key:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"An API key is required for provider '{payload.provider}'.",
        )

    encrypted_key = encrypt_secret(raw_key) if raw_key else None
    key_hint = mask_secret(raw_key) if raw_key else "local-no-key"
    default_model = (payload.default_model or "").strip() or _DEFAULT_MODELS[payload.provider]
    base_url = (payload.base_url or "").strip() or None

    cred = ProviderCredential(
        project_id=project_id,
        provider=payload.provider,
        display_name=payload.display_name.strip(),
        encrypted_api_key=encrypted_key,
        key_hint=key_hint,
        base_url=base_url,
        default_model=default_model,
        priority=payload.priority,
        is_active=payload.is_active,
    )
    db.add(cred)
    await db.commit()
    await db.refresh(cred)
    return ProviderCredentialResponse.model_validate(cred)


@router.patch("/{cred_id}", response_model=ProviderCredentialResponse)
async def update_provider_credential(
    project_id: str,
    cred_id: str,
    payload: ProviderCredentialUpdateRequest,
    db: AsyncSession = Depends(get_db_session),
) -> ProviderCredentialResponse:
    """Update provider metadata, priority, active state, or rotate its encrypted API key."""
    cred = await db.get(ProviderCredential, cred_id)
    if cred is None or cred.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider credential not found for this project",
        )

    if payload.display_name is not None:
        cred.display_name = payload.display_name.strip()
    if payload.default_model is not None:
        cred.default_model = payload.default_model.strip()
    if payload.base_url is not None:
        cred.base_url = payload.base_url.strip() or None
    if payload.priority is not None:
        cred.priority = payload.priority
    if payload.is_active is not None:
        cred.is_active = payload.is_active
    if payload.api_key is not None:
        rotated = payload.api_key.strip()
        if cred.provider in _KEY_REQUIRED_PROVIDERS and not rotated:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Cannot clear API key for provider '{cred.provider}'.",
            )
        cred.encrypted_api_key = encrypt_secret(rotated) if rotated else None
        cred.key_hint = mask_secret(rotated) if rotated else "local-no-key"

    await db.commit()
    await db.refresh(cred)
    return ProviderCredentialResponse.model_validate(cred)


@router.delete("/{cred_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider_credential(
    project_id: str,
    cred_id: str,
    db: AsyncSession = Depends(get_db_session),
) -> Response:
    """Remove a BYOK provider credential from the vault."""
    cred = await db.get(ProviderCredential, cred_id)
    if cred is None or cred.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider credential not found for this project",
        )

    await db.delete(cred)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{cred_id}/test", response_model=ProviderTestResponse)
async def test_provider_credential(
    project_id: str,
    cred_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> ProviderTestResponse:
    """Perform a lightweight connectivity and auth check against the configured provider."""
    cred = await db.get(ProviderCredential, cred_id)
    if cred is None or cred.project_id != project_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider credential not found for this project",
        )

    try:
        url, headers, mode = _resolve_test_target(cred)
    except ValueError as exc:
        return ProviderTestResponse(ok=False, latency_ms=0.0, message=str(exc))

    started = time.perf_counter()
    http_client: httpx.AsyncClient | None = getattr(request.app.state, "http_client", None)

    try:
        if http_client is not None:
            resp = await _execute_probe(http_client, url, headers, mode, cred.default_model)
        else:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await _execute_probe(client, url, headers, mode, cred.default_model)

        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
        if 200 <= resp.status_code < 300:
            return ProviderTestResponse(
                ok=True,
                latency_ms=latency_ms,
                message=f"Connected to {cred.provider} ({resp.status_code} OK)",
            )
        return ProviderTestResponse(
            ok=False,
            latency_ms=latency_ms,
            message=f"{cred.provider} returned HTTP {resp.status_code}",
        )
    except httpx.HTTPError as exc:
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
        return ProviderTestResponse(
            ok=False,
            latency_ms=latency_ms,
            message=f"Connection failed: {type(exc).__name__}",
        )


async def _execute_probe(
    client: httpx.AsyncClient,
    url: str,
    headers: dict[str, str],
    mode: str,
    default_model: str,
) -> httpx.Response:
    if mode == "post_mock":
        return await client.post(
            url,
            json={
                "model": default_model or "mock-gpt",
                "messages": [{"role": "user", "content": "ping"}],
                "max_tokens": 8,
            },
            headers=headers,
            timeout=8.0,
        )
    return await client.get(url, headers=headers, timeout=8.0)
