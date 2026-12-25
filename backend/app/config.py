"""Application settings loaded from environment variables via Pydantic Settings."""

from __future__ import annotations

import json
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized configuration for TokenShield gateway and all sub-group modules."""

    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "TokenShield"
    app_env: str = "development"
    log_level: str = "INFO"
    backend_port: int = 8000
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return ["http://localhost:3000"]
            if raw.startswith("["):
                parsed = json.loads(raw)
                return [str(item).strip() for item in parsed if str(item).strip()]
            return [item.strip() for item in raw.split(",") if item.strip()]
        return ["http://localhost:3000"]

    # Database & Cache
    database_url: str = "postgresql+asyncpg://tokenshield:tokenshield_dev_password@localhost:5432/tokenshield"
    redis_url: str = "redis://localhost:6379/0"

    # Upstream Providers
    mock_llm_url: str = "http://localhost:8001"
    primary_provider_url: str = "http://localhost:8001"
    fallback_provider_url: str = "http://localhost:8001"
    provider_timeout_seconds: float = 30.0
    allow_env_provider_fallback: bool = True

    # Security (Sub-Group 4)
    api_key_pepper: str = "dev-only-change-me-pepper-32chars"
    allow_dev_passthrough_auth: bool = True
    byok_encryption_key: str = ""

    # Rate Limiting (Sub-Group 1)
    default_rate_limit_capacity: int = 60
    default_rate_limit_refill_per_sec: float = 1.0

    # Semantic Cache & Intent Verification (Sub-Group 2)
    exact_cache_ttl_seconds: int = 3600
    semantic_similarity_threshold: float = 0.88
    embedding_backend: Literal["local", "gemini", "lightweight"] = "local"
    embedding_model_name: str = "sentence-transformers/all-MiniLM-L6-v2"
    gemini_api_key: str | None = None
    openai_api_key: str | None = None

    # Hybrid Live Playground Demo Fallback
    playground_default_provider: Literal["gemini", "openai", "mock"] = "gemini"
    playground_rate_limit_per_min: int = 20

    # Resilience (Sub-Group 3)
    loop_detection_window: int = 5
    circuit_breaker_failure_threshold: int = 5
    circuit_breaker_recovery_seconds: int = 30


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
