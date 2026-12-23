"""The wire contract for mixes and for what a reader keeps from them.

Like every other response here: a paper and a reason, never a similarity. A mix
exists because of a threshold, which makes it the one place where publishing the
number would be most tempting and least useful.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from academious.api.schemas import PaperSummary
from academious.api.schemas_profiles import DraftIn, IssueOut

MAX_IMPORT = 500


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class BecauseOut(_Strict):
    """What a paper was picked for, in the reader's own words."""

    kind: str = Field(description="stated, paper or field")
    label: str


class MixPaperOut(_Strict):
    paper: PaperSummary
    because: BecauseOut | None = Field(
        default=None, description="Absent for the paper from outside the reader's interests"
    )
    is_outside: bool = False
    read: bool = False
    saved: bool = False
    vote: Literal["more", "less"] | None = None


class MixOut(_Strict):
    id: uuid.UUID
    issued_at: datetime
    is_first: bool
    papers: list[MixPaperOut]


class NextMixOut(_Strict):
    """How close the next mix is, as of the last check."""

    checked_at: datetime
    needed: int = Field(description="Papers that make a mix")
    found: list[MixPaperOut]
    missed: list[MixPaperOut] = Field(
        description="Good papers from the last 90 days that were in no mix"
    )


class LatestMixOut(_Strict):
    mix: MixOut | None
    next: NextMixOut | None


class MixListItemOut(_Strict):
    id: uuid.UUID
    issued_at: datetime
    paper_ids: list[uuid.UUID]
    unread: int


class FirstMixIn(_Strict):
    draft: DraftIn


class FirstMixOut(_Strict):
    #: Normalised. A client should replace its own copy with this.
    draft: DraftIn
    papers: list[MixPaperOut]
    window_days: int
    issues: list[IssueOut] = Field(default_factory=list)


class CarriedPaperIn(_Strict):
    paper_id: uuid.UUID
    read: bool = False


class StartMixesIn(_Strict):
    papers: list[CarriedPaperIn] = Field(
        default_factory=list,
        max_length=20,
        description="The mix this reader already has on their device, to keep as their first",
    )


class SavedPaperOut(_Strict):
    paper: PaperSummary
    saved_at: datetime
    read: bool


class SaveIn(_Strict):
    read: bool = False


class SavedImportIn(_Strict):
    papers: list[CarriedPaperIn] = Field(min_length=1, max_length=MAX_IMPORT)


class PaperStateOut(_Strict):
    """What this reader has done with one paper."""

    saved: bool
    vote: Literal["more", "less"] | None
