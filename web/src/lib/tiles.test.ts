import { describe, expect, it } from "vitest";
import { tileFor, tilesFor } from "./tiles";

describe("tiles", () => {
  // The same table is in tests/test_mixes.py. If one changes, both do, or the
  // email shows a different cover from the site.
  it.each([
    ["00000000-0000-4000-8000-000000000000", 0],
    ["00000007-0000-4000-8000-000000000000", 1],
    ["ffffffff-0000-4000-8000-000000000000", 3],
    ["9f1c2b3a-0000-4000-8000-000000000000", 0],
  ])("gives %s tile %i", (id, tile) => {
    expect(tileFor(id)).toBe(tile);
  });

  it("does not repeat a tile within a mix", () => {
    const ids = Array.from({ length: 6 }, (_, n) => `00000006-0000-4000-8000-00000000000${String(n)}`);
    expect(tilesFor(ids)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("still draws something for an id that is not a uuid", () => {
    expect(tileFor("zzz")).toBe(0);
  });
});
