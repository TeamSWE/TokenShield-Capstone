"""Unit tests for Organization -> Project bootstrap, CRUD, and multi-tenant isolation."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from typing import Any

import pytest
from app.saas.database import get_db_session
from app.saas.models import ApiKey, Organization, Project, ProviderCredential
from app.saas.routes_projects import router as projects_router
from app.saas.routes_projects import workspaces_router
from app.saas.routes_providers import router as providers_router
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient


class _HierarchySession:
    """In-memory async session double supporting Organization, Project, ApiKey, ProviderCredential."""

    def __init__(self) -> None:
        self.orgs: dict[str, Organization] = {}
        self.projects: dict[str, Project] = {}
        self.keys: dict[str, ApiKey] = {}
        self.creds: dict[str, ProviderCredential] = {}
        self._seq = 0

    def _next_id(self, prefix: str) -> str:
        self._seq += 1
        return f"{prefix}-{self._seq}"

    async def get(self, model: type[Any], ident: str) -> Any:
        if model is Organization:
            return self.orgs.get(ident)
        if model is Project:
            return self.projects.get(ident)
        if model is ApiKey:
            return self.keys.get(ident)
        if model is ProviderCredential:
            return self.creds.get(ident)
        return None

    def add(self, obj: Any) -> None:
        now = datetime.now(UTC)
        if isinstance(obj, Organization):
            obj.id = obj.id or self._next_id("org")
            obj.created_at = obj.created_at or now
            self.orgs[obj.id] = obj
        elif isinstance(obj, Project):
            obj.id = obj.id or self._next_id("proj")
            obj.created_at = obj.created_at or now
            obj.updated_at = obj.updated_at or now
            self.projects[obj.id] = obj
        elif isinstance(obj, ApiKey):
            obj.id = obj.id or self._next_id("key")
            obj.created_at = obj.created_at or now
            self.keys[obj.id] = obj
        elif isinstance(obj, ProviderCredential):
            obj.id = obj.id or self._next_id("cred")
            obj.created_at = obj.created_at or now
            obj.updated_at = obj.updated_at or now
            self.creds[obj.id] = obj

    async def commit(self) -> None:
        return None

    async def refresh(self, obj: Any) -> None:
        if hasattr(obj, "updated_at"):
            obj.updated_at = datetime.now(UTC)

    async def delete(self, obj: Any) -> None:
        if isinstance(obj, Project):
            self.projects.pop(obj.id, None)
            for kid in [k for k, v in self.keys.items() if v.project_id == obj.id]:
                self.keys.pop(kid, None)
            for cid in [c for c, v in self.creds.items() if v.project_id == obj.id]:
                self.creds.pop(cid, None)

    async def execute(self, stmt: Any) -> Any:
        sql = str(stmt)
        params = stmt.compile().params

        if "FROM organizations" in sql:
            rows = list(self.orgs.values())
            uid = next((v for k, v in params.items() if "owner_user_id" in k), None)
            email = next((v for k, v in params.items() if "owner_email" in k), None)
            if uid is not None or email is not None:
                rows = [
                    o
                    for o in rows
                    if (uid is not None and o.owner_user_id == uid)
                    or (email is not None and o.owner_email == email)
                ]
            return SimpleNamespace(scalars=lambda: SimpleNamespace(first=lambda: rows[0] if rows else None))

        if "FROM projects" in sql:
            rows = list(self.projects.values())
            org_filter = next((v for k, v in params.items() if "org_id" in k), None)
            if org_filter is not None:
                rows = [p for p in rows if p.org_id == org_filter]
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: rows))

        if "FROM api_keys" in sql and "GROUP BY" not in sql:
            pid = next((v for k, v in params.items() if "project_id" in k), None)
            rows = [k for k in self.keys.values() if pid is None or k.project_id == pid]
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: rows))

        if "FROM provider_credentials" in sql and "GROUP BY" not in sql:
            pid = next((v for k, v in params.items() if "project_id" in k), None)
            rows = [c for c in self.creds.values() if pid is None or c.project_id == pid]
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: rows))

        return SimpleNamespace(
            all=lambda: [],
            scalars=lambda: SimpleNamespace(all=lambda: [], first=lambda: None),
        )


@pytest.mark.asyncio
async def test_workspace_bootstrap_is_idempotent() -> None:
    fake_db = _HierarchySession()
    app = FastAPI()
    app.include_router(workspaces_router)
    app.include_router(projects_router)

    async def _override_db():
        yield fake_db

    app.dependency_overrides[get_db_session] = _override_db

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        first = await client.post(
            "/api/v1/workspaces/bootstrap",
            json={"user_id": "user-abc", "email": "alice@kella.dev", "name": "Alice"},
        )
        assert first.status_code == 200
        body1 = first.json()
        assert body1["organization"]["owner_user_id"] == "user-abc"
        assert len(body1["projects"]) == 1
        assert body1["projects"][0]["name"] == "Default App"
        assert body1["projects"][0]["environment"] == "development"

        second = await client.post(
            "/api/v1/workspaces/bootstrap",
            json={"user_id": "user-abc", "email": "alice@kella.dev", "name": "Alice"},
        )
        assert second.status_code == 200
        body2 = second.json()
        assert body2["organization"]["id"] == body1["organization"]["id"]
        assert len(body2["projects"]) == 1
        assert body2["projects"][0]["id"] == body1["projects"][0]["id"]


@pytest.mark.asyncio
async def test_project_crud_and_multi_tenant_isolation() -> None:
    fake_db = _HierarchySession()
    app = FastAPI()
    app.include_router(workspaces_router)
    app.include_router(projects_router)
    app.include_router(providers_router)

    async def _override_db():
        yield fake_db

    app.dependency_overrides[get_db_session] = _override_db

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        boot = await client.post(
            "/api/v1/workspaces/bootstrap",
            json={"user_id": "user-1", "email": "dev@kella.dev", "name": "Dev"},
        )
        org_id = boot.json()["organization"]["id"]
        proj_a_id = boot.json()["projects"][0]["id"]

        created = await client.post(
            "/api/v1/projects",
            json={
                "organization_id": org_id,
                "name": "Billing Agent",
                "environment": "production",
                "description": "Production billing bot",
                "monthly_budget_usd": 250.0,
                "daily_budget_usd": 25.0,
                "rate_limit_rps": 10,
                "rate_limit_rpm": 600,
                "max_tokens_per_min": 200000,
            },
        )
        assert created.status_code == 201
        proj_b = created.json()
        proj_b_id = proj_b["id"]
        assert proj_b["slug"] == "billing-agent"
        assert proj_b["environment"] == "production"

        # Issue key & provider only on Project B
        k_resp = await client.post(f"/api/v1/projects/{proj_b_id}/keys", json={"name": "Prod Key"})
        assert k_resp.status_code == 201
        p_resp = await client.post(
            f"/api/v1/projects/{proj_b_id}/providers",
            json={
                "provider": "mock",
                "display_name": "Mock B",
                "default_model": "mock-gpt",
                "priority": 1,
            },
        )
        assert p_resp.status_code == 201

        # Verify Project A does not see Project B's keys or providers
        assert (await client.get(f"/api/v1/projects/{proj_a_id}/keys")).json() == []
        assert (await client.get(f"/api/v1/projects/{proj_a_id}/providers")).json() == []
        assert len((await client.get(f"/api/v1/projects/{proj_b_id}/keys")).json()) == 1
        assert len((await client.get(f"/api/v1/projects/{proj_b_id}/providers")).json()) == 1

        # Update Project B
        patch_resp = await client.patch(
            f"/api/v1/projects/{proj_b_id}",
            json={"name": "Billing Agent v2", "is_active": False},
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["slug"] == "billing-agent-v2"
        assert patch_resp.json()["is_active"] is False

        # Delete Project B and verify cleanup
        del_resp = await client.delete(f"/api/v1/projects/{proj_b_id}")
        assert del_resp.status_code == 204
        assert (await client.get(f"/api/v1/projects/{proj_b_id}")).status_code == 404
        assert len(fake_db.keys) == 0
        assert len(fake_db.creds) == 0
