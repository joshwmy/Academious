"""Mixes end to end: who gets one, when, what is kept, and who is told.

Vectors are placed by hand rather than encoded, because every rule here turns on
a similarity being just over or just under a line.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from academious.api.dependencies import get_retrieval_service, get_session
from academious.api.limits import limiter
from academious.api.main import app
from academious.auth import current_active_user, current_verified_user
from academious.core.config import get_settings
from academious.db.models import (
    EMBEDDING_DIM,
    Mix,
    MixProgress,
    PaperEmbedding,
    RankerWeight,
    RecommendationEvent,
    SavedPaper,
    User,
    UserResearchProfile,
)
from academious.db.session import get_engine, get_sessionmaker
from academious.embeddings.backend import EncodedBatch
from academious.mixes.email import unsubscribe_token
from academious.workers import mixes as worker
from tests.factories import make_paper

pytestmark = pytest.mark.db

MODEL = "test-model"
TOPIC = "oversmoothing in graph networks"
OTHER = "bacterial pangenome analysis"
AXES = {TOPIC: 0, OTHER: 1}
NOW = datetime.now(UTC).replace(microsecond=0)


class Backend:
    def encode_queries(self, texts):
        vectors = np.zeros((len(texts), EMBEDDING_DIM), dtype=np.float32)
        for row, text in enumerate(texts):
            vectors[row, AXES[text]] = 1.0
        return EncodedBatch(vectors=vectors, token_counts=[1] * len(texts), truncated=[False])


class Encoder:
    backend = Backend()
    model_key = MODEL


@pytest.fixture(autouse=True)
def settings(monkeypatch, engine):
    values = get_settings()
    monkeypatch.setattr(values, "mix_min_similarity_topic", 0.80)
    monkeypatch.setattr(values, "mix_min_similarity_paper", 0.90)
    # The worker opens its own sessions; point them at the test database.
    get_engine.cache_clear()
    get_sessionmaker.cache_clear()
    yield values
    get_engine().dispose()
    get_engine.cache_clear()
    get_sessionmaker.cache_clear()


@pytest.fixture
def place(session):
    counter = iter(range(10, EMBEDDING_DIM))

    def add(title, similarity=0.9, topic=TOPIC, *, days_ago=1.0, abstract="An abstract.", **extra):
        when = NOW - timedelta(days=days_ago)
        paper = make_paper(session, title, abstract=abstract, published_date=when.date(), **extra)
        paper.created_at = when
        vector = np.zeros(EMBEDDING_DIM, dtype=np.float32)
        vector[AXES[topic]] = similarity
        vector[next(counter)] = np.sqrt(1 - similarity**2)
        session.add(
            PaperEmbedding(
                paper_id=paper.id,
                model_key=MODEL,
                embedding=vector.tolist(),
                dim=EMBEDDING_DIM,
                input_strategy="title_abstract",
                input_text_hash="x",
                created_at=when,
                updated_at=when,
            )
        )
        session.commit()
        return paper.id

    return add


def draft(*topics, **overrides):
    body = {
        "fields": [],
        "interests": [{"text": topic} for topic in topics or (TOPIC,)],
        "example_papers": [],
        "negatives": [],
        "negative_papers": [],
        "blocked_topics": [],
        "discovery": {"exploration": "focused"},
    }
    return body | overrides


def add_user(session, email="reader@example.org", *, profile=True, **overrides) -> User:
    values = {
        "is_active": True,
        "is_verified": True,
        "is_superuser": False,
        "recommendation_data_consent": True,
        "mix_email": False,
    } | overrides
    user = User(
        email=email,
        hashed_password="unused",
        display_name="Reader",
        consent_version="2026-10-10",
        consented_at=NOW,
        **values,
    )
    session.add(user)
    session.flush()
    if profile:
        session.add(UserResearchProfile(user_id=user.id, schema_version=1, draft=draft()))
    session.commit()
    return user


@pytest.fixture
def user(session) -> User:
    return add_user(session)


@pytest.fixture
def client(session, user):
    limiter.reset()
    limiter.enabled = False
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[get_retrieval_service] = lambda: Encoder()
    app.dependency_overrides[current_verified_user] = lambda: user
    app.dependency_overrides[current_active_user] = lambda: user
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        limiter.enabled = True


@pytest.fixture
def outbox(monkeypatch):
    sent: list[dict] = []
    monkeypatch.setattr(worker, "mail_configured", lambda: True)
    monkeypatch.setattr(
        worker,
        "send_mail",
        lambda to, subject, text, **more: sent.append({"to": to, "subject": subject, **more}),
    )
    return sent


def mixes_of(session, user) -> list[Mix]:
    session.expire_all()
    return list(session.scalars(select(Mix).where(Mix.user_id == user.id).order_by(Mix.sequence)))


def paper_ids(mix: Mix) -> set[uuid.UUID]:
    return {paper.paper_id for paper in mix.papers}


def start(session, user, *, days_ago: float, papers=()) -> Mix:
    """A mix this reader already had."""
    from academious.db.models import MixPaper

    mix = Mix(
        user_id=user.id,
        sequence=len(mixes_of(session, user)) + 1,
        issued_at=NOW - timedelta(days=days_ago),
        papers=[MixPaper(paper_id=pid, position=n) for n, pid in enumerate(papers, 1)],
    )
    session.add(mix)
    session.commit()
    return mix


# --- when a mix goes out ----------------------------------------------------------


def test_the_first_mix_goes_out_with_one_paper(session, user, place) -> None:
    good = place("One good paper", 0.85, days_ago=60)
    place("Not close enough", 0.75)

    assert worker.run(Encoder(), now=NOW).issued == 1
    (mix,) = mixes_of(session, user)
    assert paper_ids(mix) == {good}
    assert mix.papers[0].interest_label == TOPIC


def test_two_new_papers_wait_and_a_third_makes_the_mix(session, user, place) -> None:
    old = place("In the last mix", days_ago=5)
    start(session, user, days_ago=4, papers=[old])
    new = {place("New one"), place("New two")}

    report = worker.run(Encoder(), now=NOW)
    assert (report.issued, report.waiting) == (0, 1)
    progress = session.get(MixProgress, user.id)
    assert {row["paper_id"] for row in progress.found} == {str(pid) for pid in new}

    new.add(place("New three", days_ago=0.5))
    assert worker.run(Encoder(), now=NOW).issued == 1
    latest = mixes_of(session, user)[-1]
    assert latest.sequence == 2
    assert paper_ids(latest) == new
    assert session.get(MixProgress, user.id) is None


def test_after_two_weeks_whatever_was_found_is_sent(session, user, place) -> None:
    start(session, user, days_ago=14)
    only = place("The only one")

    worker.run(Encoder(), now=NOW)
    assert paper_ids(mixes_of(session, user)[-1]) == {only}


def test_after_two_weeks_with_nothing_there_is_still_no_empty_mix(session, user, place) -> None:
    start(session, user, days_ago=30)
    place("Not close enough", 0.7)

    assert worker.run(Encoder(), now=NOW).issued == 0
    assert len(mixes_of(session, user)) == 1


def test_a_busy_field_does_not_bring_two_mixes_in_a_day(session, user, place) -> None:
    start(session, user, days_ago=0.5)
    for n in range(5):
        place(f"Paper {n}", days_ago=0.1)

    assert worker.run(Encoder(), now=NOW).issued == 0


def test_good_papers_from_before_the_last_mix_are_offered_not_counted(session, user, place) -> None:
    earlier = {place(f"Earlier {n}", days_ago=20) for n in range(5)}
    start(session, user, days_ago=3)

    assert worker.run(Encoder(), now=NOW).issued == 0
    progress = session.get(MixProgress, user.id)
    assert progress.found == []
    assert len(progress.missed) == 3
    assert {uuid.UUID(row["paper_id"]) for row in progress.missed} <= earlier


def test_a_paper_is_never_in_two_mixes_nor_one_already_saved(session, user, place) -> None:
    saved = place("Already saved")
    session.add(SavedPaper(user_id=user.id, paper_id=saved, created_at=NOW))
    session.commit()
    first = place("First")
    worker.run(Encoder(), now=NOW)
    assert paper_ids(mixes_of(session, user)[0]) == {first}

    worker.run(Encoder(), now=NOW + timedelta(days=20))
    assert len(mixes_of(session, user)) == 1


# --- answers shape the next mix ----------------------------------------------------


def _answer(client, paper_id, kind, *, session_id=None):
    response = client.post(
        "/me/interactions",
        json={
            "events": [
                {
                    "event_id": str(uuid.uuid4()),
                    "type": kind,
                    "paper_id": str(paper_id),
                    "occurred_at": datetime.now(UTC).isoformat(),
                    "session_id": session_id,
                }
            ]
        },
    )
    assert response.status_code == 200, response.text


def test_more_like_this_brings_papers_like_it(client, session, user, place) -> None:
    """A subject the reader never typed, found because they liked one paper on it."""
    liked = place("Liked", 1.0, OTHER, days_ago=40)
    start(session, user, days_ago=5, papers=[liked])
    similar = {place(f"Like it {n}", 0.95, OTHER) for n in range(3)}
    worker.run(Encoder(), now=NOW)
    assert len(mixes_of(session, user)) == 1

    _answer(client, liked, "more_like_this")
    session.commit()
    worker.run(Encoder(), now=NOW)
    latest = mixes_of(session, user)[-1]
    assert paper_ids(latest) == similar
    assert latest.papers[0].interest_kind == "paper"
    # And their own profile is still only what they typed.
    assert client.get("/me/profile").json()["example_papers"] == []


def test_taking_an_answer_back_undoes_it(client, session, user, place) -> None:
    paper = place("Changed my mind")
    worker.run(Encoder(), now=NOW)
    (mix,) = mixes_of(session, user)

    _answer(client, paper, "less_like_this", session_id=mix.id.hex)
    assert client.get(f"/me/papers/{paper}").json()["vote"] == "less"
    weight = session.get(RankerWeight, (user.id, "semantic_affinity"))
    assert weight.weight < 0

    _answer(client, paper, "clear_feedback", session_id=mix.id.hex)
    session.expire_all()
    assert client.get(f"/me/papers/{paper}").json()["vote"] is None
    assert session.get(RankerWeight, (user.id, "semantic_affinity")).weight == pytest.approx(0)


# --- the first mix, without an account ----------------------------------------------


def test_anyone_can_see_a_first_mix_and_nothing_is_stored(client, session, place) -> None:
    good = place("Good", 0.9)
    place("Weak", 0.5)

    response = client.post("/profiles/mix", json={"draft": draft()})
    assert response.status_code == 200, response.text
    body = response.json()
    assert [item["paper"]["id"] for item in body["papers"]] == [str(good)]
    assert body["papers"][0]["because"] == {"kind": "stated", "label": TOPIC}
    assert body["window_days"] == 90
    assert session.scalars(select(Mix)).all() == []
    assert session.scalars(select(RecommendationEvent)).all() == []


def test_no_similarity_reaches_the_response(client, place) -> None:
    place("Good", 0.9)
    text = client.post("/profiles/mix", json={"draft": draft()}).text
    assert "score" not in text and "similarity" not in text and "0.9" not in text


def test_an_unusable_draft_says_why(client) -> None:
    response = client.post("/profiles/mix", json={"draft": draft("AI")})
    assert response.status_code == 422


def test_the_device_mix_becomes_the_first_stored_one(client, session, user, place) -> None:
    kept, better = place("On their screen", 0.85), place("Would have won", 0.99)

    body = {"papers": [{"paper_id": str(kept), "read": True}, {"paper_id": str(uuid.uuid4())}]}
    response = client.post("/me/mixes", json=body)
    assert response.status_code == 200, response.text
    mix = response.json()["mix"]
    assert [item["paper"]["id"] for item in mix["papers"]] == [str(kept)]
    assert mix["papers"][0]["read"] is True
    assert mix["is_first"] is True
    assert mix["papers"][0]["because"]["label"] == TOPIC

    # Asking again changes nothing, whatever is sent.
    again = client.post("/me/mixes", json={"papers": [{"paper_id": str(better)}]})
    assert again.json()["mix"]["id"] == mix["id"]
    assert len(mixes_of(session, user)) == 1


# --- reading ------------------------------------------------------------------------


def test_reading_a_mix_is_remembered(client, session, user, place) -> None:
    papers = [place(f"Paper {n}") for n in range(3)]
    worker.run(Encoder(), now=NOW)
    mix = client.get("/me/mix").json()["mix"]
    assert len(mix["papers"]) == 3

    done = client.put(f"/me/mixes/{mix['id']}/papers/{papers[0]}/read")
    assert done.status_code == 204
    (listed,) = client.get("/me/mixes").json()
    assert listed["unread"] == 2
    assert set(listed["paper_ids"]) == {str(pid) for pid in papers}


def test_a_quiet_spell_reports_what_was_found(client, session, user, place) -> None:
    start(session, user, days_ago=4)
    found = place("The one so far")
    worker.run(Encoder(), now=NOW)

    upcoming = client.get("/me/mix").json()["next"]
    assert upcoming["needed"] == 3
    assert [item["paper"]["id"] for item in upcoming["found"]] == [str(found)]


def test_somebody_elses_mix_does_not_exist(client, session, place) -> None:
    other = add_user(session, "other@example.org")
    theirs = start(session, other, days_ago=1, papers=[place("Theirs")])

    assert client.get(f"/me/mixes/{theirs.id}").status_code == 404
    paper = theirs.papers[0].paper_id
    assert client.put(f"/me/mixes/{theirs.id}/papers/{paper}/read").status_code == 404


# --- saved papers -------------------------------------------------------------------


def test_saved_papers_move_between_unread_and_read(client, place) -> None:
    paper = place("Keep")
    assert client.put(f"/me/saved-papers/{paper}", json={}).status_code == 204
    assert client.get("/me/saved-papers").json()[0]["read"] is False
    client.put(f"/me/saved-papers/{paper}", json={"read": True})
    (row,) = client.get("/me/saved-papers").json()
    assert row["read"] is True and row["paper"]["title"] == "Keep"
    assert client.put(f"/me/saved-papers/{uuid.uuid4()}", json={}).status_code == 404


def test_device_saves_come_across_in_order_without_overwriting(client, place) -> None:
    known, one, two = place("Known"), place("One"), place("Two")
    client.put(f"/me/saved-papers/{known}", json={"read": True})
    papers = [{"paper_id": str(pid)} for pid in (one, uuid.uuid4(), two, known)]

    assert client.post("/me/saved-papers/import", json={"papers": papers}).status_code == 204
    rows = client.get("/me/saved-papers").json()
    assert [row["paper"]["title"] for row in rows] == ["One", "Two", "Known"]
    assert rows[-1]["read"] is True


# --- email --------------------------------------------------------------------------


def test_only_readers_who_asked_are_emailed_and_only_once(session, place, outbox) -> None:
    asked = add_user(session, "asked@example.org", mix_email=True)
    add_user(session, "quiet@example.org")
    place("Good")

    report = worker.run(Encoder(), now=NOW)
    worker.run(Encoder(), now=NOW)
    assert (report.issued, report.emailed) == (2, 1)
    (message,) = outbox
    assert message["to"] == "asked@example.org"
    assert message["subject"] == "Your new mix: one paper"
    assert mixes_of(session, asked)[0].email_state == "sent"


def test_a_failed_email_is_tried_again_and_then_dropped(
    session, place, outbox, monkeypatch
) -> None:
    user = add_user(session, "asked@example.org", mix_email=True)
    place("Good")

    def refuse(*args, **kwargs):
        raise OSError("connection refused")

    working = worker.send_mail
    monkeypatch.setattr(worker, "send_mail", refuse)
    assert worker.run(Encoder(), now=NOW).failed == 1
    (mix,) = mixes_of(session, user)
    assert mix.email_state == "pending"

    monkeypatch.setattr(worker, "send_mail", working)
    worker.run(Encoder(), now=NOW + timedelta(hours=49))
    assert outbox == []
    assert mixes_of(session, user)[0].email_state == "none"


def test_turning_emails_off_stops_one_already_waiting(session, place, outbox) -> None:
    user = add_user(session, "asked@example.org", mix_email=True)
    place("Good")
    worker.run(Encoder(), now=NOW, send_email=False)
    session.refresh(user)
    user.mix_email = False
    session.commit()

    worker.run(Encoder(), now=NOW)
    assert outbox == []


def test_the_stop_link_works_without_a_session(client, session, user) -> None:
    user.mix_email = True
    session.commit()

    assert client.get(f"/mix-email/stop?token={unsubscribe_token(user.id)}").status_code == 405
    # What a mail program posts for one-click unsubscribe.
    done = client.post(
        f"/mix-email/stop?token={unsubscribe_token(user.id)}",
        data={"List-Unsubscribe": "One-Click"},
    )
    assert done.status_code == 204
    session.commit()
    session.refresh(user)
    assert user.mix_email is False
    assert client.post("/mix-email/stop?token=forged").status_code == 400
    # Gone since the email went out: nothing to stop, and nothing to report.
    gone = unsubscribe_token(uuid.uuid4())
    assert client.post(f"/mix-email/stop?token={gone}").status_code == 204


# --- who is left out ------------------------------------------------------------------


@pytest.mark.parametrize(
    "state",
    [{"is_verified": False}, {"is_active": False}, {"recommendation_data_consent": False}],
)
def test_readers_who_cannot_or_did_not_agree_get_nothing(session, place, state) -> None:
    add_user(session, **state)
    place("Good")
    assert worker.run(Encoder(), now=NOW).readers == 0


def test_one_broken_profile_does_not_stop_the_rest(session, user, place) -> None:
    broken = add_user(session, "broken@example.org", profile=False)
    session.add(UserResearchProfile(user_id=broken.id, schema_version=1, draft=draft("AI")))
    session.commit()
    place("Good")

    report = worker.run(Encoder(), now=NOW)
    assert (report.issued, report.unbuildable, report.failed) == (1, 1, 0)


def test_deleting_an_account_takes_its_mixes_with_it(client, session, user, place) -> None:
    place("Good")
    worker.run(Encoder(), now=NOW)
    session.expire_all()
    assert client.delete("/me/account").status_code == 204
    session.commit()
    assert session.scalars(select(Mix)).all() == []
