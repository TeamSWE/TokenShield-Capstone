"""Authenticated symmetric encryption utilities for BYOK Provider Vault."""

from __future__ import annotations

import base64
import hashlib
import logging

from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings

logger = logging.getLogger(__name__)

_DEV_ENVS = {"development", "dev", "test", "testing", "local"}
_ephemeral_fernet_key: bytes | None = None
_warned_ephemeral = False


def _normalize_fernet_key(raw_key: str) -> bytes:
    """Return a valid 32-byte URL-safe base64 Fernet key from raw_key."""
    candidate = raw_key.strip().encode("utf-8")
    try:
        Fernet(candidate)
        return candidate
    except Exception:
        # Derive a deterministic 32-byte Fernet key if a passphrase was supplied.
        digest = hashlib.sha256(candidate).digest()
        return base64.urlsafe_b64encode(digest)


def _resolve_fernet(key: str | None = None) -> Fernet:
    """Resolve the active Fernet cipher from explicit key, settings, or dev fallback."""
    global _ephemeral_fernet_key, _warned_ephemeral

    if key is not None and key.strip():
        return Fernet(_normalize_fernet_key(key))

    settings = get_settings()
    if settings.byok_encryption_key.strip():
        return Fernet(_normalize_fernet_key(settings.byok_encryption_key))

    if settings.app_env.strip().lower() not in _DEV_ENVS:
        raise RuntimeError(
            "BYOK_ENCRYPTION_KEY must be configured when APP_ENV is not development/test."
        )

    if _ephemeral_fernet_key is None:
        _ephemeral_fernet_key = Fernet.generate_key()
    if not _warned_ephemeral:
        logger.warning(
            "BYOK_ENCRYPTION_KEY is unset; using ephemeral in-memory Fernet key for %s mode. "
            "Encrypted credentials will not survive process restarts.",
            settings.app_env,
        )
        _warned_ephemeral = True
    return Fernet(_ephemeral_fernet_key)


def encrypt_secret(plaintext: str, *, key: str | None = None) -> str:
    """Encrypt a plaintext provider API key using authenticated Fernet encryption."""
    if not plaintext:
        raise ValueError("Cannot encrypt an empty secret.")
    cipher = _resolve_fernet(key=key)
    return cipher.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str, *, key: str | None = None) -> str:
    """Decrypt a Fernet-encrypted provider API key back to plaintext in memory."""
    if not ciphertext:
        raise ValueError("Cannot decrypt an empty ciphertext.")
    cipher = _resolve_fernet(key=key)
    try:
        return cipher.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Invalid BYOK ciphertext or mismatched encryption key.") from exc


def mask_secret(plaintext: str) -> str:
    """Return a safe masked preview of an API key (e.g. sk-••••4a1b, AIza••••9x2F)."""
    cleaned = plaintext.strip()
    if not cleaned:
        return "••••"
    if len(cleaned) <= 6:
        return f"••••{cleaned[-2:]}" if len(cleaned) >= 2 else "••••"
    if cleaned.startswith("sk-"):
        return f"sk-••••{cleaned[-4:]}"
    return f"{cleaned[:4]}••••{cleaned[-4:]}"
