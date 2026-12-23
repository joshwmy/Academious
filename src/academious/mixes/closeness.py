"""How close a paper is to an interest, on a scale that means the same for all of them.

The model's vectors all share a large common part, and how much of it two
vectors share says nothing about either subject. Measured on real papers, an
ordinary unrelated paper scores 0.74 against *microplastics* and 0.64 against
*children learning to read*, while a good match for the second scores 0.73. No
single line can be drawn through that: at 0.80 the first reader gets everything
and the second never gets a mix.

So the common part comes off first. `reference.npz` holds the average paper
vector and the average topic vector; each side has its own subtracted, is scaled
back to length one, and only then are the two compared. Unrelated papers now
land near zero whatever the topic is, and one line works.

The averages belong to the model that made them, so they are only used for its
vectors. Any other encoder - the hashing one, the ones in tests - is compared as
it is. `scripts/calibrate_mix.py` makes the file and the numbers in
docs/evaluation.md.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from importlib.resources import files

import numpy as np

from academious.personalise.profile import Interest, InterestKind

#: Every key of the one model family these averages were taken from. The
#: quantised and full-precision builds point the same way to within a rounding.
_MODEL_FAMILY = "specter2-"


@dataclass(frozen=True, slots=True, eq=False)
class Reference:
    """The average vector on each side of a comparison."""

    paper: np.ndarray
    topic: np.ndarray


@lru_cache(maxsize=1)
def _specter2() -> Reference:
    with (
        files("academious.mixes").joinpath("reference.npz").open("rb") as handle,
        np.load(handle, allow_pickle=False) as stored,
    ):
        return Reference(paper=stored["paper"], topic=stored["topic"])


def reference_for(model_key: str) -> Reference | None:
    return _specter2() if model_key.startswith(_MODEL_FAMILY) else None


def closeness(
    vector: np.ndarray, interests: tuple[Interest, ...], reference: Reference | None
) -> list[float]:
    """One value per interest, in order. Every interest must carry a vector."""
    paper = np.asarray(vector, dtype=np.float32)
    wanted = np.stack([np.asarray(interest.vector, dtype=np.float32) for interest in interests])
    if reference is not None:
        paper = unit(paper - reference.paper)
        wanted = unit(wanted - np.stack([_average(interest, reference) for interest in interests]))
    return [float(value) for value in wanted @ paper]


def unit(vectors: np.ndarray) -> np.ndarray:
    lengths = np.linalg.norm(vectors, axis=-1, keepdims=True)
    return vectors / np.where(lengths > 0.0, lengths, 1.0)


def _average(interest: Interest, reference: Reference) -> np.ndarray:
    # An example paper went through the same adapter as the papers it is
    # compared with; words went through the other one.
    return reference.paper if interest.kind is InterestKind.PAPER else reference.topic
