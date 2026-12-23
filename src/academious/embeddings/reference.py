"""The part every SPECTER2 vector shares, and taking it off.

The model's vectors all have a large common part, and how much of it two vectors
share says nothing about either subject. Measured on real papers, an ordinary
unrelated paper scores 0.74 against *microplastics* and 0.64 against *children
learning to read*, while a good match for the second scores 0.73. So one line
cannot separate good from bad across topics, and the papers with the most of the
common part turn up near the top of every search.

`reference.npz` holds the average paper vector and the average topic vector.
Subtracting each from its own side before comparing puts unrelated papers near
zero whatever the topic is.

There are two ways to use it, and they rank almost alike:

* **On the search side only** (`topic`). The stored vectors stay as they are, so
  PostgreSQL ranks with the plain cosine it is indexed for and nothing has to be
  embedded again. Good for ordering, but its values mean nothing on their own.
* **On both sides** (`topic` or `example`, and `paper`). What a mix uses, because
  a mix needs values that can be held to a line.

The averages belong to the model that made them, so any other encoder gets
`None` and is compared as it is. `scripts/calibrate_mix.py` makes the file; the
measurements are in docs/evaluation.md.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from importlib.resources import files

import numpy as np

#: Every key of the one model family these averages were taken from. The
#: quantised and full-precision builds point the same way to within a rounding.
_MODEL_FAMILY = "specter2-"


@dataclass(frozen=True, slots=True, eq=False)
class Reference:
    """The average vector on each side of a comparison."""

    papers: np.ndarray
    topics: np.ndarray

    def topic(self, vector: np.ndarray) -> np.ndarray:
        """Words, which went through the query adapter."""
        return unit(np.asarray(vector, dtype=np.float32) - self.topics)

    def paper(self, vector: np.ndarray) -> np.ndarray:
        """A paper, whether it is being looked for or looked with."""
        return unit(np.asarray(vector, dtype=np.float32) - self.papers)


def unit(vectors: np.ndarray) -> np.ndarray:
    lengths = np.linalg.norm(vectors, axis=-1, keepdims=True)
    scaled: np.ndarray = vectors / np.where(lengths > 0.0, lengths, 1.0)
    return scaled


@lru_cache(maxsize=1)
def _specter2() -> Reference:
    with (
        files("academious.embeddings").joinpath("reference.npz").open("rb") as handle,
        np.load(handle, allow_pickle=False) as stored,
    ):
        return Reference(papers=stored["paper"], topics=stored["topic"])


def reference_for(model_key: str) -> Reference | None:
    return _specter2() if model_key.startswith(_MODEL_FAMILY) else None
