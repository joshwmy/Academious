"""The part every vector shares must not count as being about the same thing."""

from __future__ import annotations

import numpy as np

from academious.core.config import get_settings
from academious.mixes.closeness import Reference, closeness, reference_for, unit
from academious.mixes.selection import MixPolicy
from academious.personalise.profile import Interest, InterestKind


def axis(*parts: float) -> np.ndarray:
    return unit(np.asarray(parts, dtype=np.float32))


def interest(vector: np.ndarray, kind: InterestKind = InterestKind.STATED) -> Interest:
    return Interest(key=str(kind), kind=kind, label="x", text="something", vector=vector)


SHARED = np.asarray([0.8, 0.0, 0.0, 0.0], dtype=np.float32)
REFERENCE = Reference(paper=SHARED, topic=SHARED)


def test_two_vectors_that_only_share_the_common_part_are_not_close() -> None:
    paper, wanted = axis(1, 0.5, 0, 0), axis(1, 0, 0.5, 0)
    assert closeness(paper, (interest(wanted),), None)[0] > 0.75
    assert closeness(paper, (interest(wanted),), REFERENCE)[0] < 0.1


def test_the_same_subject_stays_close() -> None:
    paper = axis(1, 0.5, 0, 0)
    assert closeness(paper, (interest(paper),), REFERENCE)[0] > 0.99


def test_words_and_papers_each_lose_their_own_average() -> None:
    elsewhere = Reference(paper=SHARED, topic=np.asarray([0, 0, 0, 0.8], dtype=np.float32))
    vector = axis(1, 0.5, 0, 0)
    words, paper = closeness(
        vector, (interest(vector), interest(vector, InterestKind.PAPER)), elsewhere
    )
    assert paper > 0.99
    assert words < 0.8


def test_a_vector_equal_to_the_average_is_close_to_nothing() -> None:
    assert closeness(SHARED, (interest(axis(0, 1, 0, 0)),), REFERENCE) == [0.0]


def test_the_averages_are_used_for_the_model_they_came_from_and_no_other() -> None:
    for key in ("specter2-proximity@v1", "specter2-proximity-onnx-int8@v1"):
        reference = reference_for(key)
        assert reference is not None
        for average in (reference.paper, reference.topic):
            assert average.shape == (768,)
            assert 0.5 < np.linalg.norm(average) < 1.0
    assert reference_for("hashing-bow@v1") is None


def test_the_policy_carries_them() -> None:
    settings = get_settings()
    assert MixPolicy.from_settings(settings, "specter2-proximity@v1").reference is not None
    assert MixPolicy.from_settings(settings, "hashing-bow@v1").reference is None
