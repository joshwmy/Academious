/**
 * The whole public journey, against responses captured from the real backend.
 *
 * `fixtures/api-contract.json` is not hand-written: it is the literal output of
 * the running FastAPI application against the development corpus. That is the
 * point - a hand-made fixture proves the frontend agrees with my idea of the
 * contract, while this proves it agrees with the contract.
 *
 * One qualification, on purpose. The `fields` values were derived on 2026-09-02
 * by running the captured `topics` through `ingest/taxonomy.py`, because the
 * deployed API did not yet serve them. They are the mapping's real output over
 * real captured topics, not invented values, and the file is due a straight
 * re-capture.
 *
 * No browser and no SPECTER2. The backend keeps its own model integration test;
 * making this one load 440 MB of weights would buy nothing it does not already
 * cover.
 */

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import contract from "./fixtures/api-contract.json";
import { open, stubServer } from "./server";

describe("public journey, against captured backend responses", () => {
  it("browses, opens a paper, goes back, searches, and opens a result", async () => {
    const user = userEvent.setup();
    window.scrollTo = () => undefined;
    const results = contract.search.results.map((hit) => hit.paper);
    stubServer({
      "GET /papers": contract.papers,
      "GET /search": contract.search,
      ...Object.fromEntries(
        [...contract.papers.results, ...results].map((paper) => [`GET /papers/${paper.id}`, contract.detail]),
      ),
    });
    open("/search");

    // 1. The newest papers, as they were served.
    const newest = await screen.findByRole("list", { name: "Newest papers" });
    expect(within(newest).getAllByRole("heading").map((title) => title.textContent)).toEqual(
      contract.papers.results.map((paper) => paper.title),
    );

    // 2. One of them in full.
    await user.click(screen.getByRole("link", { name: contract.papers.results[0]!.title }));
    await screen.findByRole("heading", { level: 1, name: contract.detail.title });
    expect(screen.getByRole("heading", { name: "Abstract" })).toBeInTheDocument();

    // 3. Back to where it was opened from.
    await user.click(screen.getByRole("link", { name: "Back to papers" }));
    await screen.findByRole("list", { name: "Newest papers" });

    // 4. A search, in the order it was ranked.
    await user.type(screen.getByRole("searchbox"), "graph neural networks");
    await user.click(screen.getByRole("button", { name: "Search" }));
    const list = await screen.findByRole("list", { name: "Search results" });
    expect(within(list).getAllByRole("heading").map((title) => title.textContent)).toEqual(
      results.map((paper) => paper.title),
    );

    // 5. And one of those.
    await user.click(within(list).getByRole("link", { name: results[0]!.title }));
    await screen.findByRole("heading", { level: 1, name: contract.detail.title });
    expect(screen.getByRole("link", { name: "Back to search results" })).toHaveAttribute(
      "href",
      "/search?q=graph+neural+networks",
    );
  });
});
