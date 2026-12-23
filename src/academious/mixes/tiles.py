"""Which of the six tiles stands for a paper.

The website draws these; the email has to agree with it, or a reader opens a mix
whose cover is not the one they were sent. `web/src/lib/tiles.ts` is the same
rule, and both are tested against the same examples.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence

TILE_COUNT = 6


def tile_for(paper_id: uuid.UUID) -> int:
    return int(paper_id.hex[:8], 16) % TILE_COUNT


def tiles_for(paper_ids: Sequence[uuid.UUID]) -> list[int]:
    """One tile per paper, with no repeats until all six are used."""
    used: set[int] = set()
    tiles: list[int] = []
    for paper_id in paper_ids:
        if len(used) == TILE_COUNT:
            used.clear()
        tile = tile_for(paper_id)
        while tile in used:
            tile = (tile + 1) % TILE_COUNT
        used.add(tile)
        tiles.append(tile)
    return tiles
