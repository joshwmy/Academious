"""The candidate scan with averages taken off, in the database that runs it."""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
import pytest

from academious.db.models import EMBEDDING_DIM, PaperEmbedding
from academious.embeddings.reference import Reference, unit
from academious.personalise.pgvector import InterestScan
from academious.personalise.profile import EncodedProfile, Interest, InterestKind, InterestProfile
from tests.factories import make_paper

pytestmark = pytest.mark.db

MODEL = "scan-test"


def store(session, vectors) -> list:
    ids = []
    now = datetime.now(UTC)
    for index, vector in enumerate(vectors):
        paper = make_paper(session, f"Paper number {index}", published_date=now.date())
        session.add(
            PaperEmbedding(
                paper_id=paper.id,
                model_key=MODEL,
                embedding=vector.tolist(),
                dim=EMBEDDING_DIM,
                input_strategy="title_abstract",
                input_text_hash="x",
                created_at=now,
                updated_at=now,
            )
        )
        ids.append(paper.id)
    session.flush()
    return ids


def profile(*vectors) -> EncodedProfile:
    interests = tuple(
        Interest(key=f"i{n}", kind=InterestKind.STATED, label=f"i{n}", vector=vector)
        for n, vector in enumerate(vectors)
    )
    return EncodedProfile(profile=InterestProfile(interests=interests), model_key=MODEL)


def basis(index: int) -> np.ndarray:
    vector = np.zeros(EMBEDDING_DIM, dtype=np.float32)
    vector[index] = 1.0
    return vector


def test_the_database_computes_what_the_ranker_computes(session) -> None:
    random = np.random.default_rng(3)
    common = random.normal(size=EMBEDDING_DIM)
    papers = unit(common + random.normal(size=(12, EMBEDDING_DIM))).astype(np.float32)
    ids = store(session, papers)
    reference = Reference(papers=papers.mean(axis=0), topics=papers.mean(axis=0))
    wanted = [reference.topic(unit(paper + 0.3 * papers[0])) for paper in papers[:3]]

    scan = InterestScan(session=session, model_key=MODEL, limit=50, reference=reference)
    rows = {row[0]: row[1:-1] for row in scan.top(profile(*wanted), budget=50)}

    assert set(rows) == set(ids)
    for paper_id, paper in zip(ids, papers, strict=True):
        expected = [float(want @ reference.paper(paper)) for want in wanted]
        assert [float(value) for value in rows[paper_id]] == pytest.approx(expected, abs=2e-3)


def test_a_topic_that_scores_high_for_everything_does_not_fill_the_list(session) -> None:
    """Two interests, and one of them sits nearer the common part."""
    common, loud, quiet = basis(0), basis(1), basis(2)
    noise = [unit(common + 0.1 * basis(10 + n)) for n in range(6)]
    match = unit(common + 0.9 * quiet)
    ids = store(session, [*noise, match])
    interests = (unit(common + 0.2 * loud), unit(0.3 * common + quiet))
    reference = Reference(papers=0.95 * common, topics=0.6 * common)

    raw = InterestScan(session=session, model_key=MODEL, limit=3)
    assert ids[-1] not in {row[0] for row in raw.top(profile(*interests), budget=3)}

    moved = InterestScan(session=session, model_key=MODEL, limit=3, reference=reference)
    found = moved.top(profile(*(reference.topic(i) for i in interests)), budget=3)
    assert found[0][0] == ids[-1]
