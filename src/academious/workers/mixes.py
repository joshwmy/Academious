"""Make the mixes that are due, and tell the readers who asked to be told.

Run after `embed`, because a paper with no vector cannot be matched to anybody.
How often it runs decides how soon a reader hears about a third good paper, not
how many mixes they get: the rules for that are in `mixes/service.py` and hold
however often this is called.

**One reader, one transaction.** A profile that will not build, or a mail server
that hangs up, costs that reader this run and nobody else anything.

**Mix first, mail second, in separate transactions.** The mix is committed
before the email about it is attempted, so there is never an email linking to a
mix that was rolled back. The other order of failure, a mix whose email did not
go out, leaves it pending and the next run tries again for two days. After that
it is old news and is dropped.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select, update

from academious.api import repository
from academious.api.dependencies import get_retrieval_service
from academious.api.drafts import stored_draft
from academious.core.clock import utcnow
from academious.core.config import get_settings
from academious.core.logging import get_logger
from academious.db.models import Mix, MixEmailState, MixPaper, User, UserResearchProfile
from academious.db.session import exclusive_lock, session_scope
from academious.mail import mail_configured, send_mail
from academious.mixes.email import EmailPaper, build_email
from academious.mixes.selection import MixPolicy
from academious.mixes.service import Encoder, refresh_mix
from academious.onboarding.builder import BuildError

log = get_logger(__name__)

LOCK_NAME = "academious:mixes"
EMAIL_GIVE_UP_AFTER = timedelta(hours=48)


@dataclass(slots=True)
class MixReport:
    readers: int = 0
    issued: int = 0
    waiting: int = 0
    unbuildable: int = 0
    failed: int = 0
    emailed: int = 0


def run(
    encoder: Encoder | None = None, *, now: datetime | None = None, send_email: bool = True
) -> MixReport:
    report = MixReport()
    with exclusive_lock(LOCK_NAME) as acquired:
        if not acquired:
            log.info("mixes.already_running")
            return report
        moment = now or utcnow()
        readers = _readers()
        if readers:
            service = encoder or get_retrieval_service()
            policy = MixPolicy.from_settings(get_settings(), service.model_key)
            for user_id in readers:
                _refresh_one(user_id, service, policy, moment, report)
        if send_email:
            _send_pending(moment, report)
    log.info(
        "mixes.finished",
        readers=report.readers,
        issued=report.issued,
        waiting=report.waiting,
        unbuildable=report.unbuildable,
        failed=report.failed,
        emailed=report.emailed,
    )
    return report


def _readers() -> list[uuid.UUID]:
    # Table columns rather than `User.id`: fastapi-users declares its columns
    # as plain attributes for type checkers, so they do not type as SQL.
    user = User.__table__.c
    with session_scope() as session:
        return list(
            session.scalars(
                select(user.id)
                .join(UserResearchProfile, UserResearchProfile.user_id == user.id)
                .where(
                    user.is_active.is_(True),
                    user.is_verified.is_(True),
                    user.recommendation_data_consent.is_(True),
                )
                .order_by(user.id)
            )
        )


def _refresh_one(
    user_id: uuid.UUID,
    encoder: Encoder,
    policy: MixPolicy,
    now: datetime,
    report: MixReport,
) -> None:
    report.readers += 1
    try:
        with session_scope() as session:
            user = session.get(User, user_id)
            stored = session.get(UserResearchProfile, user_id)
            if user is None or stored is None:
                return  # Deleted since the list was read.
            result = refresh_mix(
                session,
                encoder,
                user,
                stored_draft(stored.draft),
                policy=policy,
                now=now,
                notify=True,
            )
            if result.mix is not None:
                report.issued += 1
            else:
                report.waiting += 1
    except BuildError as error:
        # Theirs to fix, and the interests page tells them how. The codes say
        # what kind of problem it is without saying what they work on.
        report.unbuildable += 1
        log.info("mixes.unbuildable_profile", codes=sorted({i.code for i in error.issues}))
    except Exception:  # noqa: BLE001 - one reader must not stop the rest
        report.failed += 1
        log.warning("mixes.reader_failed", user_id=str(user_id), exc_info=True)


def _send_pending(now: datetime, report: MixReport) -> None:
    with session_scope() as session:
        # Expired, or the reader has switched the emails off since.
        session.execute(
            update(Mix)
            .where(Mix.email_state == MixEmailState.PENDING)
            .where(
                (Mix.issued_at < now - EMAIL_GIVE_UP_AFTER)
                | Mix.user_id.in_(select(User.__table__.c.id).where(User.mix_email.is_(False)))
            )
            .values(email_state=MixEmailState.NONE)
            .execution_options(synchronize_session=False)
        )
        pending = list(
            session.scalars(
                select(Mix.id)
                .where(Mix.email_state == MixEmailState.PENDING)
                .order_by(Mix.issued_at)
            )
        )
    if not pending:
        return
    if not mail_configured():
        log.warning("mixes.mail_not_configured", pending=len(pending))
        return
    for mix_id in pending:
        try:
            with session_scope() as session:
                mix = session.get(Mix, mix_id)
                user = session.get(User, mix.user_id) if mix is not None else None
                if mix is None or user is None:
                    continue
                summaries = repository.summaries_for_ids(session, [p.paper_id for p in mix.papers])
                papers = [
                    EmailPaper(
                        paper_id=paper.paper_id,
                        title=summaries[paper.paper_id].title,
                        why=_why(paper),
                        source=summaries[paper.paper_id].venue_name,
                    )
                    for paper in mix.papers
                    if paper.paper_id in summaries
                ]
                if not papers:
                    mix.email_state = MixEmailState.NONE
                    continue
                message = build_email(user.id, mix.id, papers)
                send_mail(
                    user.email,
                    message.subject,
                    message.text,
                    html=message.html,
                    headers=message.headers,
                )
                mix.email_state = MixEmailState.SENT
                mix.emailed_at = utcnow()
            report.emailed += 1
        except Exception:  # noqa: BLE001 - one address must not stop the rest
            report.failed += 1
            log.warning("mixes.email_failed", mix_id=str(mix_id), exc_info=True)


def _why(paper: MixPaper) -> str:
    if paper.is_outside:
        return "Outside your interests"
    if paper.interest_kind == "paper":
        return "Like a paper you chose"
    return paper.interest_label or "Picked for you"
