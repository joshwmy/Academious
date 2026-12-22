/**
 * Which of the six tiles a paper wears.
 *
 * The tile comes from the paper's own id, so a paper looks the same in a mix, in
 * Saved, and in the email. `src/academious/mixes/tiles.py` is the same rule for
 * the email, and both are tested against the same examples.
 */

export const TILE_COUNT = 6;

export function tileFor(paperId: string): number {
  const value = Number.parseInt(paperId.replace(/-/g, "").slice(0, 8), 16);
  return Number.isNaN(value) ? 0 : value % TILE_COUNT;
}

/** One tile per paper, with no repeats until all six are used. */
export function tilesFor(paperIds: readonly string[]): number[] {
  const used = new Set<number>();
  return paperIds.map((id) => {
    if (used.size === TILE_COUNT) used.clear();
    let tile = tileFor(id);
    while (used.has(tile)) tile = (tile + 1) % TILE_COUNT;
    used.add(tile);
    return tile;
  });
}
