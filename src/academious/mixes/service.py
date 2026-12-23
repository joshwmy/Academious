"""When a reader gets a mix, and what is kept about it.

The rules a reader is told, in the order they are applied:

1. The first mix looks back over the last 90 days, and goes out with whatever
   clears the line, even one paper. There is nothing to wait for.
2. After that, only papers that arrived since the last mix count. Three of them
   make a new mix.
3. After two weeks without three, whatever has been found is sent.
4. Nothing found means nothing sent, and the page says so.

A paper is never in two mixes, and never in one after the reader saved it, chose
it as an example or said *less like this* about it.

Everything here runs inside the caller's transaction, under a lock per reader,
so the job and a page load that both think a mix is due cannot both make one.
"""

from __future__ import annotations

import uuid
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Any, Protocol

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from academious.db.models import (
    Mix,
    MixEmailState,
    MixPaper,
    MixProgress,
    RecommendationEvent,
    SavedPaper,
    User,
)
from academious.db.session import advisory_key
from academious.embeddings.backend import EmbeddingBackend
from academious.mixes.selection import (
    MIX_BUDGET,
    MixItem,
    MixPolicy,
    Selection,
    match_interest,
    select_papers,
)
from academious.onboarding.builder import BuildResult, ProfileBuilder
from academious.onboarding.corpus import DatabasePapers
from academious.onboarding.draft import (
    MAX_EXAMPLE_PAPERS,
    ExamplePaper,
    NegativePaper,
    ProfileDraft,
)
from academious.personalise.corpus_feed import corpus_facts, corpus_sources, reader_weights
from academious.personalise.feedback import EventType
from academious.personalise.profile import MAX_INTERESTS

#: How far back an answer still steers the next mix.
FEEDBACK_WINDOW_DAYS = 90
#: At most this many answers of each kind join the profile, newest first. Each
#: one is another distance to compute for every paper in the window.
MAX_FEEDBACK_PAPERS = 4
#: "Good ones you missed" on a quiet day.
MAX_MISSED = 3

MORE = "more"
LESS = "less"
_VOTES: Mapping[str, str | None] = {
    EventType.MORE_LIKE_THIS: MORE,
    EventType.LESS_LIKE_THIS: LESS,
    EventType.NOT_RELEVANT: LESS,
    EventType.DISMISS: LESS,
    EventType.CLEAR_FEEDBACK: None,
}


class Encoder(Protocol):
    """The part of `RetrievalService` a mix needs."""

    @property
    def backend(self) -> EmbeddingBackend: ...
    @property
    def model_key(self) -> str: ...


@dataclass(frozen=True, slots=True)
class Refresh:
    """What one check did."""

    mix: Mix | None = None
    found: int = 0


def build_profile(
    session: Session, encoder: Encoder, draft: ProfileDraft, *, now: datetime
) -> BuildResult:
    return ProfileBuilder(
        encode=lambda texts: list(encoder.backend.encode_queries(list(texts)).vectors),
        papers=DatabasePapers(session, encoder.model_key),
        model_key=encoder.model_key,
        now=now,
    ).build(draft)


def first_selection(
    session: Session,
    encoder: Encoder,
    built: BuildResult,
    *,
    policy: MixPolicy,
    now: datetime,
) -> Selection:
    """What a reader nobody knows would get. Reads the corpus, stores nothing."""
    return _select(session, encoder, built, policy=policy, now=now)


def refresh_mix(
    session: Session,
    encoder: Encoder,
    user: User,
    draft: ProfileDraft,
    *,
    policy: MixPolicy,
    now: datetime,
    notify: bool,
    keep: Sequence[uuid.UUID] = (),
) -> Refresh:
    """Issue a mix if one is due, otherwise record how close it is.

    `keep` is for the reader who made a mix before they had an account: their
    first stored mix is the one already on their screen, not a second opinion.
    """
    session.execute(select(func.pg_advisory_xact_lock(advisory_key(f"mix:{user.id}"))))
    last = latest_mix(session, user.id)
    if last is not None and now - last.issued_at < timedelta(hours=policy.min_gap_hours):
        return Refresh()

    steered = with_feedback(session, user.id, draft, now=now)
    built = build_profile(session, encoder, steered, now=now)

    if last is None:
        items = _carried(session, encoder, built, keep, policy=policy, now=now) if keep else ()
        if not items:
            selection = _select(
                session, encoder, built, policy=policy, now=now, draft=steered, user_id=user.id
            )
            items = selection.papers(policy)
        if not items:
            _store_progress(session, user.id, now, found=(), missed=())
            return Refresh()
        return Refresh(_issue(session, user, items, sequence=1, now=now, notify=notify), len(items))

    fresh = _select(
        session,
        encoder,
        built,
        policy=policy,
        now=now,
        draft=steered,
        user_id=user.id,
        arrived_after=last.issued_at,
    )
    waited = now - last.issued_at >= timedelta(days=policy.max_wait_days)
    if len(fresh.strong) >= policy.min_papers or (waited and fresh.strong):
        mix = _issue(
            session,
            user,
            fresh.papers(policy),
            sequence=last.sequence + 1,
            now=now,
            notify=notify,
        )
        return Refresh(mix, len(fresh.strong))

    earlier = _select(
        session, encoder, built, policy=policy, now=now, draft=steered, user_id=user.id
    )
    already = {item.paper_id for item in fresh.strong}
    missed = [item for item in earlier.strong if item.paper_id not in already][:MAX_MISSED]
    _store_progress(session, user.id, now, found=fresh.strong, missed=missed)
    return Refresh(None, len(fresh.strong))


def latest_mix(session: Session, user_id: uuid.UUID) -> Mix | None:
    return session.scalar(
        select(Mix).where(Mix.user_id == user_id).order_by(Mix.sequence.desc()).limit(1)
    )


def progress_items(rows: Iterable[Mapping[str, Any]]) -> list[MixItem]:
    return [
        MixItem(
            paper_id=uuid.UUID(row["paper_id"]),
            interest_key=row.get("interest_key"),
            interest_label=row.get("interest_label"),
            interest_kind=row.get("interest_kind"),
        )
        for row in rows
    ]


def votes(
    session: Session,
    user_id: uuid.UUID,
    paper_ids: Sequence[uuid.UUID] | None = None,
    *,
    since: datetime | None = None,
) -> dict[uuid.UUID, str]:
    """The reader's standing answer per paper, most recently answered first.

    The log is append-only, so the last word wins and *taking it back* is
    itself a word. Ties on `occurred_at` fall to arrival order.
    """
    statement = (
        select(RecommendationEvent.paper_id, RecommendationEvent.event_type)
        .where(
            RecommendationEvent.user_id == user_id,
            RecommendationEvent.event_type.in_([str(kind) for kind in _VOTES]),
        )
        .order_by(RecommendationEvent.occurred_at.desc(), RecommendationEvent.received_at.desc())
    )
    if paper_ids is not None:
        statement = statement.where(RecommendationEvent.paper_id.in_(paper_ids))
    if since is not None:
        statement = statement.where(RecommendationEvent.occurred_at >= since)
    standing: dict[uuid.UUID, str | None] = {}
    for paper_id, event_type in session.execute(statement).all():
        standing.setdefault(paper_id, _VOTES[EventType(event_type)])
    return {paper_id: vote for paper_id, vote in standing.items() if vote is not None}


def with_feedback(
    session: Session, user_id: uuid.UUID, draft: ProfileDraft, *, now: datetime
) -> ProfileDraft:
    """The reader's profile, plus what they have said about papers lately.

    *More like this* makes the paper an example and *less like this* makes it a
    counter-example, for this calculation only. The stored profile is theirs to
    edit and does not fill up with papers they never put there.
    """
    chosen = {paper.paper_id for paper in draft.example_papers}
    refused = {paper.paper_id for paper in draft.negative_papers}
    standing = votes(session, user_id, since=now - timedelta(days=FEEDBACK_WINDOW_DAYS))
    room = MAX_INTERESTS - (
        len(draft.fields) + len(draft.interests) + len(draft.negatives) + len(chosen) + len(refused)
    )
    more: list[ExamplePaper] = []
    less: list[NegativePaper] = []
    for paper_id, vote in standing.items():
        if room <= 0:
            break
        if paper_id in chosen or paper_id in refused:
            continue
        if vote == MORE:
            if len(more) >= MAX_FEEDBACK_PAPERS or len(chosen) + len(more) >= MAX_EXAMPLE_PAPERS:
                continue
            more.append(ExamplePaper(paper_id=paper_id))
        else:
            if len(less) >= MAX_FEEDBACK_PAPERS or len(refused) + len(less) >= MAX_EXAMPLE_PAPERS:
                continue
            less.append(NegativePaper(paper_id=paper_id))
        room -= 1
    return replace(
        draft,
        example_papers=(*draft.example_papers, *more),
        negative_papers=(*draft.negative_papers, *less),
    )


# --- internals -----------------------------------------------------------------


def _select(
    session: Session,
    encoder: Encoder,
    built: BuildResult,
    *,
    policy: MixPolicy,
    now: datetime,
    draft: ProfileDraft | None = None,
    user_id: uuid.UUID | None = None,
    arrived_after: datetime | None = None,
) -> Selection:
    draft = draft or built.draft
    exclude = {paper.paper_id for paper in draft.example_papers}
    exclude |= {paper.paper_id for paper in draft.negative_papers}
    if user_id is not None:
        exclude |= _already_dealt_with(session, user_id)
    return select_papers(
        policy.reader(built.encoded),
        corpus_sources(
            session,
            encoder.model_key,
            budget=MIX_BUDGET,
            now=now,
            user_id=user_id,
            arrived_after=arrived_after,
            reference=policy.reference,
        ),
        corpus_facts(session, encoder.model_key, now=now, user_id=user_id),
        today=now.date(),
        policy=policy,
        weights=reader_weights(session, built.encoded.preferences, user_id),
        exclude=exclude,
    )


def _already_dealt_with(session: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    mixed = session.scalars(
        select(MixPaper.paper_id).join(Mix, Mix.id == MixPaper.mix_id).where(Mix.user_id == user_id)
    )
    saved = session.scalars(select(SavedPaper.paper_id).where(SavedPaper.user_id == user_id))
    refused = (paper_id for paper_id, vote in votes(session, user_id).items() if vote == LESS)
    return {*mixed, *saved, *refused}


def _carried(
    session: Session,
    encoder: Encoder,
    built: BuildResult,
    paper_ids: Sequence[uuid.UUID],
    *,
    policy: MixPolicy,
    now: datetime,
) -> tuple[MixItem, ...]:
    """The mix a reader brings with them, with its reasons worked out again.

    Only ids are taken from the browser. Which interest each paper answers is
    recomputed here, so nothing a client says ends up in the stored reasons.
    """
    wanted = list(dict.fromkeys(paper_ids))[: policy.max_papers]
    facts = corpus_facts(session, encoder.model_key, now=now)(wanted)
    labels = {
        interest.value: interest.label
        for interest in built.profile.interests
        if interest.value is not None
    }
    reader = policy.reader(built.encoded)
    items: list[MixItem] = []
    for paper_id in wanted:
        known = facts.get(paper_id)
        if known is None:
            continue
        match = match_interest(policy.paper(known).vector, reader, policy)
        if match.interest is not None and match.margin >= 0.0:
            items.append(
                MixItem(
                    paper_id=paper_id,
                    interest_key=match.interest.key,
                    interest_label=match.interest.label,
                    interest_kind=str(match.interest.kind),
                )
            )
            continue
        field_label = next((labels[slug] for slug in known.field_slugs if slug in labels), None)
        if match.interest is None and field_label is not None:
            items.append(
                MixItem(paper_id=paper_id, interest_label=field_label, interest_kind="field")
            )
        else:
            items.append(MixItem(paper_id=paper_id, is_outside=True))
    return tuple(items)


def _issue(
    session: Session,
    user: User,
    items: Sequence[MixItem],
    *,
    sequence: int,
    now: datetime,
    notify: bool,
) -> Mix:
    mix = Mix(
        id=uuid.uuid4(),
        user_id=user.id,
        sequence=sequence,
        issued_at=now,
        email_state=(MixEmailState.PENDING if notify and user.mix_email else MixEmailState.NONE),
        papers=[
            MixPaper(
                paper_id=item.paper_id,
                position=position,
                interest_key=item.interest_key,
                interest_label=item.interest_label,
                interest_kind=item.interest_kind,
                is_outside=item.is_outside,
            )
            for position, item in enumerate(items, start=1)
        ],
    )
    session.add(mix)
    for position, item in enumerate(items, start=1):
        if not item.features:
            continue
        # The same "issued" row a feed writes: an answer about this paper later
        # has to be read against the features it was picked on.
        session.add(
            RecommendationEvent(
                user_id=user.id,
                paper_id=item.paper_id,
                event_type="issued",
                occurred_at=now,
                received_at=now,
                position=position,
                interest_key=item.interest_key,
                session_id=mix.id.hex,
                consent_version=user.consent_version or "",
                feature_snapshot=dict(item.features),
            )
        )
    session.execute(delete(MixProgress).where(MixProgress.user_id == user.id))
    session.flush()
    return mix


def _store_progress(
    session: Session,
    user_id: uuid.UUID,
    now: datetime,
    *,
    found: Sequence[MixItem],
    missed: Sequence[MixItem],
) -> None:
    session.merge(
        MixProgress(
            user_id=user_id,
            checked_at=now,
            found=[_progress_row(item) for item in found],
            missed=[_progress_row(item) for item in missed],
        )
    )
    session.flush()


def _progress_row(item: MixItem) -> dict[str, Any]:
    return {
        "paper_id": str(item.paper_id),
        "interest_key": item.interest_key,
        "interest_label": item.interest_label,
        "interest_kind": item.interest_kind,
    }
