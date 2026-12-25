"""add_org_owner_and_project_hierarchy_fields

Revision ID: c4e8a19d2f30
Revises: a7f4e92b1d08
Create Date: 2026-12-25 22:45:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c4e8a19d2f30"
down_revision: str | Sequence[str] | None = "a7f4e92b1d08"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add owner tracking on organizations and environment/budget/tier fields on projects."""
    op.add_column(
        "organizations",
        sa.Column("owner_user_id", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "organizations",
        sa.Column("owner_email", sa.String(length=256), nullable=True),
    )
    op.create_index(
        op.f("ix_organizations_owner_user_id"),
        "organizations",
        ["owner_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_organizations_owner_email"),
        "organizations",
        ["owner_email"],
        unique=False,
    )

    op.add_column(
        "projects",
        sa.Column("slug", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "projects",
        sa.Column(
            "environment",
            sa.String(length=24),
            nullable=False,
            server_default="development",
        ),
    )
    op.add_column(
        "projects",
        sa.Column("description", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "projects",
        sa.Column(
            "daily_budget_usd",
            sa.Float(),
            nullable=False,
            server_default="10.0",
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "rate_limit_rps",
            sa.Integer(),
            nullable=False,
            server_default="5",
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "max_tokens_per_min",
            sa.Integer(),
            nullable=False,
            server_default="100000",
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "tier",
            sa.String(length=24),
            nullable=False,
            server_default="startup",
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
    )
    op.add_column(
        "projects",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(op.f("ix_projects_slug"), "projects", ["slug"], unique=False)


def downgrade() -> None:
    """Remove hierarchy fields from projects and organizations."""
    op.drop_index(op.f("ix_projects_slug"), table_name="projects")
    op.drop_column("projects", "updated_at")
    op.drop_column("projects", "is_active")
    op.drop_column("projects", "tier")
    op.drop_column("projects", "max_tokens_per_min")
    op.drop_column("projects", "rate_limit_rps")
    op.drop_column("projects", "daily_budget_usd")
    op.drop_column("projects", "description")
    op.drop_column("projects", "environment")
    op.drop_column("projects", "slug")

    op.drop_index(op.f("ix_organizations_owner_email"), table_name="organizations")
    op.drop_index(op.f("ix_organizations_owner_user_id"), table_name="organizations")
    op.drop_column("organizations", "owner_email")
    op.drop_column("organizations", "owner_user_id")
