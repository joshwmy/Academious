"""Mixes: a short stored set of papers per reader, and the email about it.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-22
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Both additive, with a default or nullable, so the previous release keeps
    # working against this schema while the new one rolls out.
    op.add_column(
        "user_account",
        sa.Column("mix_email", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column("saved_paper", sa.Column("read_at", sa.DateTime(timezone=True), nullable=True))

    op.create_table(
        "mix",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("email_state", sa.String(length=16), server_default="none", nullable=False),
        sa.Column("emailed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["user_account.id"],
            name=op.f("fk_mix_user_id_user_account"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_mix")),
        sa.UniqueConstraint("user_id", "sequence", name="uq_mix_user_sequence"),
    )
    op.create_table(
        "mix_paper",
        sa.Column("mix_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("paper_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("interest_key", sa.Text(), nullable=True),
        sa.Column("interest_label", sa.Text(), nullable=True),
        sa.Column("interest_kind", sa.String(length=16), nullable=True),
        sa.Column("is_outside", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("position > 0", name=op.f("ck_mix_paper_position_positive")),
        sa.ForeignKeyConstraint(
            ["mix_id"], ["mix.id"], name=op.f("fk_mix_paper_mix_id_mix"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["paper_id"],
            ["paper.id"],
            name=op.f("fk_mix_paper_paper_id_paper"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("mix_id", "paper_id", name=op.f("pk_mix_paper")),
    )
    op.create_index(op.f("ix_mix_paper_paper_id"), "mix_paper", ["paper_id"])
    op.create_table(
        "mix_progress",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("found", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("missed", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["user_account.id"],
            name=op.f("fk_mix_progress_user_id_user_account"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_mix_progress")),
    )


def downgrade() -> None:
    op.drop_table("mix_progress")
    op.drop_index(op.f("ix_mix_paper_paper_id"), table_name="mix_paper")
    op.drop_table("mix_paper")
    op.drop_table("mix")
    op.drop_column("saved_paper", "read_at")
    op.drop_column("user_account", "mix_email")
