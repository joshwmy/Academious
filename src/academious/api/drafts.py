"""Between the draft on the wire and the draft the profile builder takes.

Its own module because three things now need it: the stateless preview, the
account endpoints, and the mix job, which reads a stored draft back out of the
database. The stored form *is* the wire form, so there is one translation and
one set of validation rules however a draft arrives.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from academious.api import schemas_profiles as wire
from academious.onboarding.draft import (
    DiscoveryChoices,
    ExamplePaper,
    NegativeInterest,
    NegativePaper,
    ProfileDraft,
    TextInterest,
)


def stored_draft(values: Mapping[str, Any]) -> ProfileDraft:
    """A reader's saved draft, revalidated on the way out."""
    return draft_from(wire.DraftIn.model_validate(values))


def draft_from(body: wire.DraftIn) -> ProfileDraft:
    return ProfileDraft(
        fields=tuple(body.fields),
        interests=tuple(
            TextInterest(
                text=item.text,
                importance=item.importance,
                horizon=item.horizon,
                label=item.label,
            )
            for item in body.interests
        ),
        example_papers=tuple(
            ExamplePaper(
                paper_id=item.paper_id,
                importance=item.importance,
                horizon=item.horizon,
                label=item.label,
            )
            for item in body.example_papers
        ),
        negatives=tuple(
            NegativeInterest(text=item.text, strength=item.strength, label=item.label)
            for item in body.negatives
        ),
        negative_papers=tuple(
            NegativePaper(paper_id=item.paper_id, strength=item.strength, label=item.label)
            for item in body.negative_papers
        ),
        blocked_topics=tuple(body.blocked_topics),
        discovery=DiscoveryChoices(
            freshness=body.discovery.freshness,
            exploration=body.discovery.exploration,
            publication=body.discovery.publication,
        ),
    )


def draft_to(draft: ProfileDraft) -> wire.DraftIn:
    return wire.DraftIn(
        fields=list(draft.fields),
        interests=[
            wire.InterestIn(
                text=item.text,
                importance=item.importance,
                horizon=item.horizon,
                label=item.label,
            )
            for item in draft.interests
        ],
        example_papers=[
            wire.ExamplePaperIn(
                paper_id=item.paper_id,
                importance=item.importance,
                horizon=item.horizon,
                label=item.label,
            )
            for item in draft.example_papers
        ],
        negatives=[
            wire.NegativeIn(text=item.text, strength=item.strength, label=item.label)
            for item in draft.negatives
        ],
        negative_papers=[
            wire.NegativePaperIn(paper_id=item.paper_id, strength=item.strength, label=item.label)
            for item in draft.negative_papers
        ],
        blocked_topics=list(draft.blocked_topics),
        discovery=wire.DiscoveryIn(
            freshness=draft.discovery.freshness,
            exploration=draft.discovery.exploration,
            publication=draft.discovery.publication,
        ),
    )
