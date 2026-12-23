"""The part every vector shares must not count as being about the same thing."""

from __future__ import annotations

import uuid

import numpy as np
import pytest

from academious.core.config import get_settings
from academious.embeddings.reference import Reference, reference_for, unit
from academious.mixes.selection import MixPolicy, match_interest
from academious.personalise.features import PaperFacts
from academious.personalise.profile import (
    EncodedProfile,
    Interest,
    InterestKind,
    InterestProfile,
    Polarity,
)
from academious.retrieval import semantic


def axis(*parts: float) -> np.ndarray:
    return unit(np.asarray(parts, dtype=np.float32))


SHARED = np.asarray([0.8, 0.0, 0.0, 0.0], dtype=np.float32)
ELSEWHERE = np.asarray([0.0, 0.0, 0.0, 0.8], dtype=np.float32)
REFERENCE = Reference(papers=SHARED, topics=SHARED)


def test_two_vectors_that_only_share_the_common_part_are_not_close() -> None:
    paper, topic = axis(1, 0.5, 0, 0), axis(1, 0, 0.5, 0)
    assert paper @ topic > 0.75
    assert REFERENCE.paper(paper) @ REFERENCE.topic(topic) < 0.1


def test_the_same_subject_stays_close() -> None:
    paper = axis(1, 0.5, 0, 0)
    assert REFERENCE.paper(paper) @ REFERENCE.topic(paper) > 0.99


def test_a_vector_equal_to_the_average_is_close_to_nothing() -> None:
    assert not REFERENCE.paper(SHARED).any()


def test_a_mix_takes_the_right_average_off_each_kind_of_interest() -> None:
    policy = MixPolicy(0.3, 0.4, reference=Reference(papers=SHARED, topics=ELSEWHERE))
    vector = axis(1, 0.5, 0, 0.5)
    interests = (
        Interest(key="words", kind=InterestKind.STATED, label="w", vector=vector),
        Interest(key="paper", kind=InterestKind.PAPER, label="p", vector=vector),
        Interest(
            key="no", kind=InterestKind.PAPER, label="n", vector=vector, polarity=Polarity.NEGATIVE
        ),
        Interest(key="field", kind=InterestKind.FIELD, label="f", value="medicine"),
    )
    reader = policy.reader(
        EncodedProfile(profile=InterestProfile(interests=interests), model_key="test")
    )
    moved = {interest.key: interest.vector for interest in reader.profile.interests}
    assert np.allclose(moved["words"], unit(vector - ELSEWHERE))
    assert np.allclose(moved["paper"], unit(vector - SHARED))
    assert np.allclose(moved["no"], unit(vector - SHARED))
    assert moved["field"] is None

    same = policy.paper(PaperFacts(paper_id=uuid.uuid4(), vector=vector))
    match = match_interest(same.vector, reader, policy)
    assert match.interest is not None and match.interest.key == "paper"
    assert match.margin == pytest.approx(1.0 - 0.4)


def test_the_averages_are_used_for_the_model_they_came_from_and_no_other() -> None:
    for key in ("specter2-proximity@v1", "specter2-proximity-onnx-int8@v1"):
        reference = reference_for(key)
        assert reference is not None
        for average in (reference.papers, reference.topics):
            assert average.shape == (768,)
            assert 0.5 < np.linalg.norm(average) < 1.0
    assert reference_for("hashing-bow@v1") is None


def test_the_policy_carries_them() -> None:
    settings = get_settings()
    assert MixPolicy.from_settings(settings, "specter2-proximity@v1").reference is not None
    assert MixPolicy.from_settings(settings, "hashing-bow@v1").reference is None


@pytest.mark.parametrize(
    ("model_key", "moved"), [("specter2-proximity@v1", True), ("hashing-bow@v1", False)]
)
def test_search_moves_the_query_only_for_that_model(monkeypatch, model_key, moved) -> None:
    query = unit(np.ones(768, dtype=np.float32))
    searched = []
    monkeypatch.setattr(semantic, "encode_query", lambda backend, text: query)
    monkeypatch.setattr(semantic, "search", lambda session, vector, **rest: searched.append(vector))
    semantic.search_text(None, "coral reefs", backend=None, model_key=model_key)
    assert np.allclose(searched[0], query) is not moved
