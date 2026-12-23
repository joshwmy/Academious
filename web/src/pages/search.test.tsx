/** Search, browsing and one paper: what is asked for, and what is shown. */

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { jsonError, makeDetail, makePage, makeSummary } from "../test/factories";
import { draft, open, reader, signIn, stubServer } from "../test/server";
import { saveProfileDraft } from "../lib/profileStorage";

const found = (...titles: string[]) => ({
  query: "graphs",
  count: titles.length,
  limit: 20,
  results: titles.map((title, n) => ({ rank: n + 1, paper: makeSummary({ id: `p${String(n)}`, title }) })),
});
const page = (total: number) => makePage([makeSummary({ id: "n", title: "Newest paper" })], { total });

beforeEach(() => {
  window.scrollTo = () => undefined;
});

describe("browsing", () => {
  it("shows the newest papers when nothing has been searched for", async () => {
    const server = stubServer({ "GET /papers": page(2455) });
    open("/search");
    expect(await screen.findByRole("link", { name: "Newest paper" })).toHaveAttribute("href", "/papers/n");
    expect(screen.getByText("2,455 papers, newest first")).toBeInTheDocument();
    expect(server.to("GET", "/search")).toHaveLength(0);
  });

  it("pages forward, keeps the filters, and goes back to the start when one changes", async () => {
    const user = userEvent.setup();
    const server = stubServer({ "GET /papers": (call: { query: URLSearchParams }) =>
      makePage([makeSummary({ id: "n", title: "Newest paper" })], { total: 60, offset: Number(call.query.get("offset") ?? 0) }) });
    const { where } = open("/search?source=arxiv");
    await user.click(await screen.findByRole("button", { name: "Next page" }));
    await waitFor(() => expect(where()).toBe("/search?source=arxiv&offset=20"));
    expect(server.to("GET", "/papers").at(-1)?.query.get("offset")).toBe("20");
    expect(server.to("GET", "/papers").at(-1)?.query.get("source")).toBe("arxiv");

    await user.click(await screen.findByRole("checkbox", { name: "Peer reviewed" }));
    await waitFor(() => expect(where()).not.toContain("offset"));
    expect(where()).toContain("source=arxiv");
  });

  it("distinguishes an empty corpus from filters nothing fits, and offers a way out", async () => {
    const user = userEvent.setup();
    stubServer({ "GET /papers": makePage([], { total: 0 }) });
    const { where } = open("/search?preprints=only_preprints");
    expect(await screen.findByRole("heading", { name: "No papers match these filters" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByRole("heading", { name: "No papers yet" })).toBeInTheDocument();
    expect(where()).toBe("/search");
  });
});

describe("search", () => {
  it("searches once, on submit, and puts the query in the address", async () => {
    const user = userEvent.setup();
    const server = stubServer({ "GET /papers": page(1), "GET /search": found("First", "Second") });
    const { where } = open("/search?source=arxiv");
    await user.type(await screen.findByRole("searchbox", { name: "Search papers" }), "  graphs ");
    expect(server.to("GET", "/search")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("link", { name: "First" });
    expect(server.to("GET", "/search")).toHaveLength(1);
    expect(server.to("GET", "/search")[0]?.query.get("q")).toBe("graphs");
    expect(new URLSearchParams(where().split("?")[1]).get("source")).toBe("arxiv");
  });

  it("keeps the order the server chose", async () => {
    stubServer({ "GET /search": found("Zebra", "Apple", "Mango") });
    open("/search?q=graphs");
    const list = await screen.findByRole("list", { name: "Search results" });
    expect(within(list).getAllByRole("heading").map((title) => title.textContent)).toEqual(["Zebra", "Apple", "Mango"]);
    expect(screen.getByText("3 papers, best match first")).toBeInTheDocument();
  });

  it("drops a filter the server does not know instead of sending it", async () => {
    const server = stubServer({ "GET /search": found("First") });
    open("/search?q=graphs&source=scihub&field=alchemy");
    await screen.findByRole("link", { name: "First" });
    const { query } = server.to("GET", "/search")[0]!;
    expect(query.has("source")).toBe(false);
    expect(query.has("field")).toBe(false);
  });

  it("changes one field at a time and says what that hides", async () => {
    const user = userEvent.setup();
    const server = stubServer({ "GET /search": found("First") });
    open("/search?q=graphs");
    await screen.findByRole("link", { name: "First" });
    await user.selectOptions(screen.getByRole("combobox", { name: "Field" }), "neuroscience");
    await waitFor(() => expect(server.to("GET", "/search")).toHaveLength(2));
    expect(server.to("GET", "/search")[1]?.query.getAll("field")).toEqual(["neuroscience"]);
    expect(screen.getByText(/Some papers come with no field/)).toBeInTheDocument();
  });

  it("says nothing found means here, not everywhere", async () => {
    stubServer({ "GET /search": found() });
    open("/search?q=zzz");
    expect(await screen.findByText(/not everything ever published/, { selector: "section p" })).toBeInTheDocument();
  });

  it("tells a reader going too fast how long to wait", async () => {
    const server = stubServer({ "GET /search": jsonError(429, "slow down", "30") });
    open("/search?q=graphs");
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again in about 30 seconds");
    expect(server.to("GET", "/search")).toHaveLength(1);
  });

  it("offers another try when search is busy, and none when the query was refused", async () => {
    const user = userEvent.setup();
    let busy = true;
    stubServer({ "GET /search": () => (busy ? jsonError(503, "busy", "5") : found("First")) });
    const view = open("/search?q=graphs");
    expect(await screen.findByRole("alert")).toHaveTextContent("Search is busy");
    busy = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("link", { name: "First" });
    view.unmount();

    stubServer({ "GET /search": jsonError(422, "Bad query") });
    open("/search?q=graphs");
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});

describe("following a search", () => {
  it("adds it to the interests on this device, or in the account", async () => {
    const user = userEvent.setup();
    saveProfileDraft(draft);
    stubServer({ "GET /search": found("First") });
    const view = open("/search?q=protein+folding");
    await user.click(await screen.findByRole("button", { name: "Follow this topic" }));
    expect(await screen.findByRole("button", { name: "Added to your interests" })).toBeDisabled();
    expect(localStorage.getItem("academious:profile:v1")).toContain("protein folding");
    view.unmount();

    localStorage.clear();
    signIn();
    const server = stubServer({
      "GET /users/me": reader, "GET /me/saved-papers": [], "GET /search": found("First"),
      "GET /me/profile": draft, "PUT /me/profile": draft,
    });
    open("/search?q=protein+folding");
    await user.click(await screen.findByRole("button", { name: "Follow this topic" }));
    await waitFor(() => expect(server.to("PUT", "/me/profile")).toHaveLength(1));
    expect(JSON.stringify(server.to("PUT", "/me/profile")[0]?.body)).toContain("protein folding");
  });

  it("starts setup with the topic for someone who has no interests", async () => {
    const user = userEvent.setup();
    stubServer({ "GET /search": found("First") });
    const { where } = open("/search?q=protein+folding");
    await user.click(await screen.findByRole("button", { name: "Follow this topic" }));
    await waitFor(() => expect(where()).toBe("/welcome?topic=protein%20folding"));
  });
});

describe("one paper", () => {
  const at = "/papers/p1";
  const show = (overrides: Parameters<typeof makeDetail>[0] = {}) =>
    stubServer({ "GET /papers/p1": makeDetail({ id: "p1", ...overrides }) });

  it("shows the whole abstract, the facts and a safe link to the PDF", async () => {
    show();
    open(at);
    expect(await screen.findByText(/A full abstract, longer than the preview/)).toBeInTheDocument();
    const pdf = screen.getByRole("link", { name: /Read the PDF/ });
    expect(pdf).toHaveAttribute("href", "https://example.org/paper.pdf");
    expect(pdf).toHaveAttribute("target", "_blank");
    expect(pdf).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByText("Free. You can share and reuse it, with credit")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /10\.1101/ })).toHaveAttribute("href", "https://doi.org/10.1101/2026.08.21.000000");
  });

  it("never turns a hostile address into a link", async () => {
    show({
      doi: null,
      open_access: { status: "green", is_open: true, url: "javascript:alert(1)", pdf_url: "data:text/html,x", licence: null },
      retraction_status: "retracted",
      retraction_notice_url: "javascript:alert(2)",
    });
    const { container } = open(at);
    await screen.findByRole("heading", { level: 1 });
    for (const link of container.querySelectorAll("a")) {
      expect(link.getAttribute("href")).toMatch(/^(\/|#|https:)/);
    }
  });

  it("shows markup in an abstract as text", async () => {
    show({ abstract: "<img src=x onerror=alert(1)> and <b>bold</b>" });
    const { container } = open(at);
    expect(await screen.findByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("puts a retraction before the title", async () => {
    show({ retraction_status: "retracted", retraction_notice_url: "https://example.org/notice" });
    open(at);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This paper has been retracted");
    expect(within(alert).getByRole("link", { name: /Read the retraction notice/ })).toBeInTheDocument();
    const title = screen.getByRole("heading", { level: 1 });
    expect(alert.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows an answer given before, and takes it back", async () => {
    const user = userEvent.setup();
    signIn();
    const server = stubServer({
      "GET /users/me": reader, "GET /me/saved-papers": [],
      "GET /papers/p1": makeDetail({ id: "p1" }),
      "GET /me/papers/p1": { saved: false, vote: "more" },
      "POST /me/interactions": { accepted: 1 },
    });
    open(at);
    await user.click(await screen.findByRole("button", { name: "More like this", pressed: true }));
    expect(await screen.findByRole("button", { name: "More like this", pressed: false })).toBeInTheDocument();
    expect(server.to("POST", "/me/interactions")[0]?.body).toMatchObject({ events: [{ type: "clear_feedback" }] });
  });

  it("says so when a paper or a page is not here", async () => {
    stubServer({});
    const view = open(at);
    expect(await screen.findByRole("alert")).toHaveTextContent("We don’t have this paper");
    view.unmount();
    open("/nowhere");
    expect(await screen.findByRole("heading", { name: "This page doesn’t exist" })).toBeInTheDocument();
  });
});
