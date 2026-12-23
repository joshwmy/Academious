"""One reader's sources, facts and weights, wired to the corpus.

`feed.build_feed` takes its sources and facts as arguments and never touches a
database. Something has to assemble the PostgreSQL ones, and until mixes existed
the preview endpoint was the only caller, so it lived there. The mix job runs in
a worker with no request, and it needs exactly the same assembly.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from academious.db.models import RankerWeight
from academious.embeddings.reference import Reference
from academious.personalise.account_sources import (
    AccountFacts,
    CollaborativeSource,
    SequentialSource,
)
from academious.personalise.candidates import CandidateBudget, CandidateSource
from academious.personalise.feed import FactsProvider, FeedConfig, FeedResult, build_feed
from academious.personalise.pgvector import (
    AdjacentInterestSource,
    DatabaseFacts,
    ExactFieldSource,
    InterestScan,
    SemanticInterestSource,
)
from academious.personalise.profile import EncodedProfile, Preferences
from academious.personalise.ranking import DeterministicRanker, Weights, weights_for
from academious.personalise.rerank import DiversityPolicy

#: The adjacent band on the scale that is left once averages are taken off: a
#: near miss for a mix, whose own line is drawn inside it.
CENTRED_ADJACENCY = (0.20, 0.46)


def corpus_sources(
    session: Session,
    model_key: str,
    *,
    budget: int,
    now: datetime,
    user_id: uuid.UUID | None = None,
    arrived_after: datetime | None = None,
    reference: Reference | None = None,
) -> list[CandidateSource]:
    """Every source that applies to this reader, in budget order.

    `arrived_after` narrows the interest and field sources to papers this corpus
    gained since then, which is what "new since your last mix" means. It is an
    arrival time and not a publication date: a paper published on Monday and
    harvested on Thursday is new to the reader on Thursday.

    `reference` goes with a profile whose interests have had their average taken
    off, and does the same to the papers they are compared with.
    """
    today = now.date()
    # One pass over the embeddings serves both the semantic and the adjacent
    # source; see InterestScan for what two passes cost.
    scan = InterestScan(
        session=session,
        model_key=model_key,
        limit=budget,
        today=today,
        arrived_after=arrived_after,
        reference=reference,
    )
    if reference is not None:
        scan.floor, scan.ceiling = CENTRED_ADJACENCY
    sources: list[CandidateSource] = [
        SemanticInterestSource(session=session, model_key=model_key, today=today, scan=scan),
        ExactFieldSource(session=session, today=today, arrived_after=arrived_after),
    ]
    if user_id is not None and arrived_after is None:
        sources.extend(
            [
                SequentialSource(session=session, user_id=user_id),
                CollaborativeSource(session=session, user_id=user_id),
            ]
        )
    # Last, so it spends what the earlier sources left rather than competing
    # with established and behavioural signals for the budget.
    sources.append(
        AdjacentInterestSource(session=session, model_key=model_key, today=today, scan=scan)
    )
    return sources


def corpus_facts(
    session: Session, model_key: str, *, now: datetime, user_id: uuid.UUID | None = None
) -> FactsProvider:
    base = DatabaseFacts(session, model_key)
    if user_id is None:
        return base
    return AccountFacts(base=base, session=session, user_id=user_id, now=now)


def reader_weights(
    session: Session, preferences: Preferences, user_id: uuid.UUID | None = None
) -> Weights:
    """The stated preferences' weights, moved by what this reader has taught us."""
    base = weights_for(preferences)
    if user_id is None:
        return base
    learned = {
        row.feature_name: min(2.0, max(0.0, base.values[row.feature_name] + row.weight))
        for row in session.scalars(
            select(RankerWeight).where(RankerWeight.user_id == user_id)
        ).all()
        if row.feature_name in base.values
    }
    return Weights({**base.values, **learned}) if learned else base


def corpus_feed(
    session: Session,
    model_key: str,
    profile: EncodedProfile,
    *,
    limit: int,
    budget: int,
    now: datetime,
    user_id: uuid.UUID | None = None,
) -> FeedResult:
    preferences = profile.preferences
    sources: Sequence[CandidateSource] = corpus_sources(
        session, model_key, budget=budget, now=now, user_id=user_id
    )
    return build_feed(
        profile,
        sources,
        corpus_facts(session, model_key, now=now, user_id=user_id),
        today=now.date(),
        config=FeedConfig(
            limit=limit,
            budget=CandidateBudget(total=budget, exploration_share=preferences.exploration),
            diversity=DiversityPolicy(exploration_share=preferences.exploration),
        ),
        # The reader's appetite for new work, translated where weights are
        # understood rather than here.
        ranker=DeterministicRanker(weights=reader_weights(session, preferences, user_id)),
    )
