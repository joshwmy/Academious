"""A mix: the short set of papers a reader was given, kept as it was given.

A feed is recomputed on every request. A mix is not, and that is the point of
storing it: the reader is promised something finite, so the third paper has to
still be the third paper tomorrow, *previous mixes* has to list what was really
sent, and a paper that has been in one mix must never turn up in another.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from academious.db.base import Base, uuid_pk


class MixEmailState(StrEnum):
    #: Nobody asked to be told, or the reader was looking at it when it was made.
    NONE = "none"
    PENDING = "pending"
    SENT = "sent"


class Mix(Base):
    __tablename__ = "mix"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id", ondelete="CASCADE"), nullable=False
    )
    #: 1 for the reader's first mix. Unique per reader, so two processes that
    #: both decide a mix is due cannot both issue it.
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    email_state: Mapped[str] = mapped_column(
        String(16), nullable=False, default=MixEmailState.NONE, server_default="none"
    )
    emailed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    papers: Mapped[list[MixPaper]] = relationship(
        back_populates="mix",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="MixPaper.position",
        lazy="selectin",
    )

    __table_args__ = (UniqueConstraint("user_id", "sequence", name="uq_mix_user_sequence"),)


class MixPaper(Base):
    __tablename__ = "mix_paper"

    mix_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("mix.id", ondelete="CASCADE"), primary_key=True
    )
    paper_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("paper.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    #: Why it was picked, as it stood that day. Copied rather than looked up,
    #: because the reader may rename or remove the interest tomorrow and the
    #: reason they were given does not change with it.
    interest_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    interest_label: Mapped[str | None] = mapped_column(Text, nullable=True)
    interest_kind: Mapped[str | None] = mapped_column(String(16), nullable=True)
    #: The one paper a mix may carry from just beyond the reader's interests.
    is_outside: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    mix: Mapped[Mix] = relationship(back_populates="papers")

    __table_args__ = (CheckConstraint("position > 0", name="position_positive"),)


class MixProgress(Base):
    """What the last check found on the way to the next mix.

    Written by the mix job and read by the page, so opening the site on a quiet
    day costs two primary-key lookups instead of a scan of the corpus. Replaced
    on every check and deleted when a mix goes out.
    """

    __tablename__ = "mix_progress"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id", ondelete="CASCADE"), primary_key=True
    )
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    #: Papers that will be in the next mix unless better ones arrive first.
    found: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    #: Good papers from the last 90 days that no mix had room for.
    missed: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
