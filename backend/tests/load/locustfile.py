"""Locust 200-user concurrency load test suite for TokenShield (Sub-Group 1, Issue #3)."""

from __future__ import annotations

import os
import random
import uuid

from locust import HttpUser, between, task

_CACHE_WARM_PROMPTS = [
    "How do I open a Stripe billing portal session in Node.js?",
    "Explain token bucket rate limiting in Redis Lua.",
    "How do I verify an HMAC SHA-256 webhook signature in FastAPI?",
    "What is the difference between CLOSED, OPEN, and HALF-OPEN circuit breakers?",
]


class TokenShieldGatewayUser(HttpUser):
    """Simulates high-concurrency API clients hitting /v1/chat/completions."""

    wait_time = between(0.05, 0.25)

    def on_start(self) -> None:
        api_key = os.getenv("TOKENSHIELD_LOAD_API_KEY", "").strip()
        self.headers: dict[str, str] = {"Content-Type": "application/json"}
        if api_key:
            self.headers["Authorization"] = f"Bearer {api_key}"

    @task(4)
    def chat_completion_cache_hit(self) -> None:
        """Repeated prompt traffic expected to hit Tier-1/Tier-2 cache (< 50ms p95)."""
        prompt = random.choice(_CACHE_WARM_PROMPTS)
        payload = {
            "model": "gpt-4o-mini",
            "messages": [{"role": "user", "content": prompt}],
            "temperature": 0.0,
        }
        with self.client.post(
            "/v1/chat/completions",
            json=payload,
            headers=self.headers,
            name="/v1/chat/completions [cache]",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 429):
                resp.success()
            else:
                resp.failure(f"Unexpected status {resp.status_code}")

    @task(1)
    def chat_completion_cache_miss(self) -> None:
        """Unique prompt traffic exercising full pipeline + upstream provider."""
        payload = {
            "model": "gpt-4o-mini",
            "messages": [
                {
                    "role": "user",
                    "content": f"Summarize distributed tracing span {uuid.uuid4().hex}",
                }
            ],
            "temperature": 0.2,
        }
        with self.client.post(
            "/v1/chat/completions",
            json=payload,
            headers=self.headers,
            name="/v1/chat/completions [miss]",
            catch_response=True,
        ) as resp:
            if resp.status_code in (200, 429):
                resp.success()
            else:
                resp.failure(f"Unexpected status {resp.status_code}")
