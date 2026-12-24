"""add_provider_credentials_table

Revision ID: a7f4e92b1d08
Revises: c387f162cf28
Create Date: 2026-12-25 00:08:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a7f4e92b1d08"
down_revision: str | Sequence[str] | None = "c387f162cf28"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create provider_credentials table for encrypted BYOK provider keys."""
    op.create_table(
        "provider_credentials",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("encrypted_api_key", sa.Text(), nullable=True),
        sa.Column("key_hint", sa.String(length=64), nullable=False),
        sa.Column("base_url", sa.String(length=512), nullable=True),
        sa.Column("default_model", sa.String(length=120), nullable=False),
        sa.Column("priority", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_provider_credentials_project_id"),
        "provider_credentials",
        ["project_id"],
        unique=False,
    )
    op.create_index(
        "ix_provider_credentials_project_priority",
        "provider_credentials",
        ["project_id", "priority"],
        unique=False,
    )


def downgrade() -> None:
    """Drop provider_credentials table."""
    op.drop_index("ix_provider_credentials_project_priority", table_name="provider_credentials")
    op.drop_index(op.f("ix_provider_credentials_project_id"), table_name="provider_credentials")
    op.drop_table("provider_credentials")
