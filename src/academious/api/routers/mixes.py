"""Mixes over HTTP: the first one for anybody, the stored ones for a reader.

`POST /profiles/mix` is anonymous and stores nothing. It is how a visitor sees a
mix before they are asked for an email address, and it follows the rules of the
rest of `/profiles`: the draft goes in, papers come out, and only counts reach
the log.

Everything under `/me` needs a verified reader. A page load only ever *reads* a
stored mix. The scan that makes one runs in the worker, except for a reader's
first, which they are sitting in front of the screen waiting for.
"""

from __future__ import annotations

import time
import uuid
from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from academious.api import repository
from academious.api import schemas_mixes as wire
from academious.api.concurrency import search_gate
from academious.api.dependencies import get_retrieval_service, get_session
from academious.api.drafts import draft_from, draft_to, stored_draft
from academious.api.limits import limiter, read_limit, search_limit
from academious.api.routers.papers import _summary
from academious.api.routers.profiles import _issue
from academious.auth import current_verified_user
from academious.core.clock import utcnow
from academious.core.config import get_settings
from academious.core.logging import get_logger
from academious.db.models import Mix, MixProgress, SavedPaper, User, UserResearchProfile
from academious.mixes import service as mixes
from academious.mixes.email import read_unsubscribe_token
from academious.mixes.selection import MixItem, MixPolicy
from academious.onboarding.builder import BuildError
from academious.personalise.pgvector import DEFAULT_WINDOW_DAYS
from academious.retrieval.service import RetrievalService

router = APIRouter(tags=["mixes"])
log = get_logger(__name__)

UNPROCESSABLE = 422
MAX_LISTED_MIXES = 200


@router.post(
    "/profiles/mix",
    summary="The first mix a research profile would get",
    response_model=wire.FirstMixOut,
    responses={
        422: {"description": "The draft cannot become a profile"},
        429: {"description": "Rate limit exceeded"},
        503: {"description": "At capacity"},
    },
    description=(
        "Up to six papers from the last 90 days that are close enough to the draft's "
        "interests to be worth reading. The list may be short or empty: unlike the preview, "
        "a mix is never padded. Nothing is stored."
    ),
)
@limiter.limit(search_limit)
def first_mix(
    request: Request,
    response: Response,
    body: wire.FirstMixIn,
    session: Annotated[Session, Depends(get_session)],
    service: Annotated[RetrievalService, Depends(get_retrieval_service)],
) -> wire.FirstMixOut:
    started = time.perf_counter()
    now = utcnow()
    policy = MixPolicy.from_settings(get_settings(), service.model_key)
    try:
        built = mixes.build_profile(session, service, draft_from(body.draft), now=now)
    except BuildError as error:
        raise _unbuildable(error) from error
    with search_gate.acquire():
        selection = mixes.first_selection(session, service, built, policy=policy, now=now)
    papers = _papers(session, selection.papers(policy))
    log.info(
        "api.first_mix",
        # Counts only, as in `/profiles`.
        interests=len(built.profile.interests),
        returned=len(papers),
        elapsed_ms=round((time.perf_counter() - started) * 1000.0, 1),
    )
    return wire.FirstMixOut(
        draft=draft_to(built.draft),
        papers=papers,
        window_days=DEFAULT_WINDOW_DAYS,
        issues=[_issue(issue) for issue in built.issues],
    )


@router.post("/me/mixes", response_model=wire.LatestMixOut, summary="Start getting mixes")
def start_mixes(
    body: wire.StartMixesIn,
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
    service: Annotated[RetrievalService, Depends(get_retrieval_service)],
) -> wire.LatestMixOut:
    """Make sure this reader has a first mix. Safe to call again."""
    if mixes.latest_mix(session, user.id) is None:
        stored = session.get(UserResearchProfile, user.id)
        if stored is None:
            raise HTTPException(status_code=409, detail="Create a research profile first.")
        try:
            with search_gate.acquire():
                made = mixes.refresh_mix(
                    session,
                    service,
                    user,
                    stored_draft(stored.draft),
                    policy=MixPolicy.from_settings(get_settings(), service.model_key),
                    now=utcnow(),
                    notify=False,
                    keep=[paper.paper_id for paper in body.papers],
                ).mix
        except BuildError as error:
            raise _unbuildable(error) from error
        if made is not None:
            read = {paper.paper_id for paper in body.papers if paper.read}
            for paper in made.papers:
                if paper.paper_id in read:
                    paper.read_at = made.issued_at
            session.flush()
    return _latest(session, user)


@router.get("/me/mix", response_model=wire.LatestMixOut, summary="The latest mix")
def latest(
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
) -> wire.LatestMixOut:
    return _latest(session, user)


@router.get("/me/mixes", response_model=list[wire.MixListItemOut], summary="Every mix so far")
def list_mixes(
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
) -> list[wire.MixListItemOut]:
    rows = session.scalars(
        select(Mix)
        .where(Mix.user_id == user.id)
        .order_by(Mix.sequence.desc())
        .limit(MAX_LISTED_MIXES)
    ).all()
    return [
        wire.MixListItemOut(
            id=mix.id,
            issued_at=mix.issued_at,
            paper_ids=[paper.paper_id for paper in mix.papers],
            unread=sum(1 for paper in mix.papers if paper.read_at is None),
        )
        for mix in rows
    ]


@router.get("/me/mixes/{mix_id}", response_model=wire.MixOut, summary="One mix")
def get_mix(
    mix_id: uuid.UUID,
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
) -> wire.MixOut:
    return _mix_out(session, user, _owned(session, user, mix_id))


@router.put(
    "/me/mixes/{mix_id}/papers/{paper_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Mark a paper in a mix as read",
)
def mark_read(
    mix_id: uuid.UUID,
    paper_id: uuid.UUID,
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    mix = _owned(session, user, mix_id)
    paper = next((row for row in mix.papers if row.paper_id == paper_id), None)
    if paper is None:
        raise HTTPException(status_code=404, detail="That paper is not in this mix.")
    if paper.read_at is None:
        paper.read_at = utcnow()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/me/papers/{paper_id}", response_model=wire.PaperStateOut, summary="Your answer on one paper"
)
def paper_state(
    paper_id: uuid.UUID,
    user: Annotated[User, Depends(current_verified_user)],
    session: Annotated[Session, Depends(get_session)],
) -> wire.PaperStateOut:
    return wire.PaperStateOut(
        saved=session.get(SavedPaper, (user.id, paper_id)) is not None,
        vote=mixes.votes(session, user.id, [paper_id]).get(paper_id),  # type: ignore[arg-type]
    )


@router.post(
    "/mix-email/stop",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Stop mix emails from the link in one",
    description=(
        "Takes the signed token from the email instead of a session, so it works from any "
        "device and from a mail program's own unsubscribe button (RFC 8058). POST only: link "
        "scanners follow every GET in a message and would unsubscribe people who never asked."
    ),
)
@limiter.limit(read_limit)
def stop_email(
    request: Request,
    response: Response,
    token: Annotated[str, Query(max_length=1024)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    user_id = read_unsubscribe_token(token)
    if user_id is None:
        raise HTTPException(status_code=400, detail="That link is not valid.")
    user = session.get(User, user_id)
    # An account deleted since the email went out has stopped getting mail,
    # which is what was asked for.
    if user is not None:
        user.mix_email = False
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- projections ----------------------------------------------------------------


def _latest(session: Session, user: User) -> wire.LatestMixOut:
    mix = mixes.latest_mix(session, user.id)
    progress = session.get(MixProgress, user.id)
    upcoming = None
    if progress is not None:
        upcoming = wire.NextMixOut(
            checked_at=progress.checked_at,
            needed=get_settings().mix_min_papers,
            found=_papers(session, mixes.progress_items(progress.found), user=user),
            missed=_papers(session, mixes.progress_items(progress.missed), user=user),
        )
    return wire.LatestMixOut(
        mix=_mix_out(session, user, mix) if mix is not None else None, next=upcoming
    )


def _owned(session: Session, user: User, mix_id: uuid.UUID) -> Mix:
    mix = session.get(Mix, mix_id)
    # Somebody else's mix and no mix at all are the same answer.
    if mix is None or mix.user_id != user.id:
        raise HTTPException(status_code=404, detail="Unknown mix.")
    return mix


def _mix_out(session: Session, user: User, mix: Mix) -> wire.MixOut:
    items = [
        MixItem(
            paper_id=paper.paper_id,
            interest_key=paper.interest_key,
            interest_label=paper.interest_label,
            interest_kind=paper.interest_kind,
            is_outside=paper.is_outside,
        )
        for paper in mix.papers
    ]
    read = {paper.paper_id for paper in mix.papers if paper.read_at is not None}
    return wire.MixOut(
        id=mix.id,
        issued_at=mix.issued_at,
        is_first=mix.sequence == 1,
        papers=_papers(session, items, user=user, read=read),
    )


def _papers(
    session: Session,
    items: Sequence[MixItem],
    *,
    user: User | None = None,
    read: set[uuid.UUID] | None = None,
) -> list[wire.MixPaperOut]:
    ids = [item.paper_id for item in items]
    summaries = repository.summaries_for_ids(session, ids)
    saved: set[uuid.UUID] = set()
    standing: dict[uuid.UUID, str] = {}
    if user is not None and ids:
        saved = set(
            session.scalars(
                select(SavedPaper.paper_id).where(
                    SavedPaper.user_id == user.id, SavedPaper.paper_id.in_(ids)
                )
            )
        )
        standing = mixes.votes(session, user.id, ids)
    return [
        wire.MixPaperOut(
            paper=_summary(summaries[item.paper_id]),
            because=(
                wire.BecauseOut(kind=item.interest_kind, label=item.interest_label)
                if item.interest_label and item.interest_kind
                else None
            ),
            is_outside=item.is_outside,
            read=item.paper_id in (read or ()),
            saved=item.paper_id in saved,
            vote=standing.get(item.paper_id),  # type: ignore[arg-type]
        )
        for item in items
        if item.paper_id in summaries
    ]


def _unbuildable(error: BuildError) -> HTTPException:
    return HTTPException(
        status_code=UNPROCESSABLE, detail="; ".join(issue.message for issue in error.issues)
    )
