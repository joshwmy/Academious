/** The mix, the reader and the quiet screen, for guests and for accounts. */

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { jsonError, makeDetail, makeSummary } from "../test/factories";
import { draft, guestWith, mixPaper, open, reader, signIn, stubServer } from "../test/server";

const first = makeSummary({ id: "a", title: "First paper" });
const second = makeSummary({ id: "b", title: "Second paper" });
const papers = [mixPaper(first), mixPaper(second, { because: null, is_outside: true })];
const details = {
  "GET /papers/a": makeDetail({ id: "a", title: "First paper", abstract: "All of the first abstract." }),
  "GET /papers/b": makeDetail({ id: "b", title: "Second paper", abstract: "All of the second abstract." }),
};
const mix = { id: "m-1", issued_at: "2026-10-08T08:00:00Z", window_days: 14, is_first: false, papers };
const next = { found: [], needed: 3, sends_by: null, missed: [] };
const account = { "GET /users/me": reader, "GET /me/saved-papers": [] };

describe("a guest's mix", () => {
  it("shows every paper with why it is there, and says it is only on this device", async () => {
    stubServer({});
    guestWith(papers);
    open("/mix");

    expect(await screen.findByRole("heading", { level: 1, name: "Your first mix" })).toBeInTheDocument();
    const list = within(screen.getByRole("region", { name: "Papers in this mix" }));
    expect(list.getAllByRole("heading", { level: 3 }).map((title) => title.textContent)).toEqual([
      "First paper",
      "Second paper",
    ]);
    expect(list.getByText(/^Graph neural networks\./)).toBeInTheDocument();
    expect(list.getByText(/^Outside your interests\./)).toBeInTheDocument();
    expect(screen.getByText(/on this device only/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/signup");
  });

  it("sends someone with no interests to setup", async () => {
    stubServer({});
    const { where } = open("/mix");
    await screen.findByRole("heading", { name: "What do you work on?" });
    expect(where()).toBe("/welcome");
  });

  it("reads one paper at a time to an end, keeping saves and answers on the device", async () => {
    const user = userEvent.setup();
    stubServer(details);
    guestWith(papers);
    open("/mix");

    await user.click(await screen.findByRole("link", { name: "Start reading" }));
    expect(await screen.findByRole("heading", { level: 1, name: "First paper" })).toBeInTheDocument();
    expect(await screen.findByText("All of the first abstract.")).toBeInTheDocument();
    expect(screen.getByText("Because you follow graph neural networks")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Saved", pressed: true })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next paper" }));
    const title = await screen.findByRole("heading", { level: 1, name: "Second paper" });
    expect(title).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "More like this" }));
    expect(screen.getByText("Your next mix will lean this way.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByRole("heading", { level: 1, name: "That’s the whole mix" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "First paper" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Second paper" })).not.toBeInTheDocument();

    const kept = JSON.parse(localStorage.getItem("academious:mix:v1") ?? "") as { papers: { read: boolean }[] };
    expect(kept.papers.map((item) => item.read)).toEqual([true, true]);
    expect(JSON.parse(localStorage.getItem("academious:votes:v1") ?? "")).toEqual({ b: "more" });
  });

  it("opens the reader at the paper that was picked, and at the first unread one otherwise", async () => {
    stubServer(details);
    guestWith([mixPaper(first, { read: true }), mixPaper(second)]);
    const view = open("/mix/read");
    expect(await screen.findByRole("heading", { level: 1, name: "Second paper" })).toBeInTheDocument();
    view.unmount();
    open("/mix/read?paper=1");
    expect(await screen.findByRole("heading", { level: 1, name: "First paper" })).toBeInTheDocument();
  });

  it("copes with a place in the address that does not exist", async () => {
    stubServer(details);
    guestWith(papers);
    open("/mix/read?paper=99");
    expect(await screen.findByRole("heading", { level: 1, name: "Second paper" })).toBeInTheDocument();
  });
});

describe("an account's mix", () => {
  it("marks papers read on the server and shows the quiet screen after", async () => {
    signIn();
    const user = userEvent.setup();
    const server = stubServer({
      ...account,
      ...details,
      "GET /me/mix": { mix, next: { ...next, found: [mixPaper(makeSummary({ id: "c", title: "Found since" }))] } },
      "GET /me/mixes/m-1": mix,
      "PUT /me/mixes/m-1/papers/a/read": null,
      "PUT /me/mixes/m-1/papers/b/read": null,
    });
    open("/mix");

    expect(await screen.findByRole("heading", { level: 1, name: "Your latest mix" })).toBeInTheDocument();
    expect(screen.queryByText(/on this device only/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Start reading" }));
    await user.click(await screen.findByRole("button", { name: "Next paper" }));
    await user.click(await screen.findByRole("button", { name: "Finish" }));
    await waitFor(() => expect(server.to("PUT", "/me/mixes/m-1/papers/b/read")).toHaveLength(1));

    await user.click(screen.getAllByRole("link", { name: /Back to your mix/ })[0]!);
    await user.click(await screen.findByRole("link", { name: "Mix" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Your next mix isn’t ready yet" })).toBeInTheDocument();
    expect(screen.getByText(/We’ve found one paper worth your time/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Next mix: 1 of at least 3 papers found" })).toBeInTheDocument();
    expect(screen.queryByText("Found since")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "See the one so far" }));
    expect(screen.getByRole("link", { name: "Found since" })).toHaveAttribute("href", "/papers/c");
  });

  it("turns the emails on from the quiet screen", async () => {
    signIn();
    const user = userEvent.setup();
    let wants = false;
    const server = stubServer({
      ...account,
      "GET /users/me": () => ({ ...reader, mix_email: wants }),
      "PATCH /users/me": () => {
        wants = true;
        return { ...reader, mix_email: true };
      },
      "GET /me/mix": { mix: { ...mix, papers: papers.map((item) => ({ ...item, read: true })) }, next },
    });
    open("/mix");
    await user.click(await screen.findByRole("button", { name: "Email me when it’s ready" }));
    expect(await screen.findByText("We’ll email you when it’s ready.")).toBeInTheDocument();
    expect(server.to("PATCH", "/users/me")[0]?.body).toEqual({ mix_email: true });
  });

  it("makes the first mix for an account that has none yet", async () => {
    signIn();
    const server = stubServer({
      ...account,
      "GET /me/mix": { mix: null, next: null },
      "POST /me/mixes": { mix: { ...mix, is_first: true }, next },
    });
    open("/mix");
    expect(await screen.findByRole("heading", { level: 1, name: "Your first mix" })).toBeInTheDocument();
    expect(server.to("POST", "/me/mixes")).toHaveLength(1);
  });

  it("sends an account with no interests to setup", async () => {
    signIn();
    stubServer({ ...account, "GET /me/mix": { mix: null, next: null }, "POST /me/mixes": jsonError(409, "No interests") });
    open("/mix");
    expect(await screen.findByRole("heading", { name: "What do you work on?" })).toBeInTheDocument();
  });

  it("puts a save back when the server refuses it, and says so", async () => {
    signIn();
    const user = userEvent.setup();
    stubServer({ ...account, "GET /me/mix": { mix, next }, "PUT /me/saved-papers/a": jsonError(500, "no") });
    open("/mix");
    const actions = within(await screen.findByRole("group", { name: "Actions for First paper" }));
    await user.click(actions.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(actions.getByRole("button", { name: "Save", pressed: false })).toBeInTheDocument();
  });

  it("lists previous mixes with what is left to read", async () => {
    signIn();
    stubServer({
      ...account,
      "GET /me/mixes": [
        { id: "m-2", issued_at: "2026-10-10T08:00:00Z", is_first: false, paper_ids: ["a", "b", "c"], unread: 3 },
        { id: "m-1", issued_at: "2026-10-03T08:00:00Z", is_first: true, paper_ids: ["a", "b"], unread: 1 },
      ],
    });
    open("/mixes");
    expect(await screen.findByRole("link", { name: "Saturday 10 October" })).toHaveAttribute("href", "/mixes/m-2");
    expect(screen.getByText("Three papers. Latest")).toBeInTheDocument();
    expect(screen.getByText("Two papers. 1 left to read")).toBeInTheDocument();
  });

  it("does not show one reader's mix to someone signed out", async () => {
    stubServer({});
    guestWith(papers);
    open("/mixes/m-1");
    expect(await screen.findByRole("alert")).toHaveTextContent("We can’t find that");
  });
});

describe("moving into an account", () => {
  it("takes the interests, mix, saves and answers across once the email is confirmed", async () => {
    guestWith([mixPaper(first, { read: true }), mixPaper(second)]);
    localStorage.setItem("academious:votes:v1", JSON.stringify({ b: "less" }));
    localStorage.setItem("academious:bookmark:a", "true");
    localStorage.setItem("academious:wants-mix-email", "true");
    signIn();
    const server = stubServer({
      ...account,
      ...details,
      "PUT /me/profile": draft,
      "POST /me/saved-papers/import": null,
      "POST /me/mixes": { mix: { ...mix, is_first: true }, next },
      "POST /me/interactions": { accepted: 1 },
      "PATCH /users/me": { ...reader, mix_email: true },
      "GET /me/mix": { mix: { ...mix, is_first: true }, next },
    });
    open("/mix");
    await screen.findByRole("heading", { level: 1, name: "Your first mix" });

    expect(server.to("PUT", "/me/profile")[0]?.body).toEqual(draft);
    expect(server.to("POST", "/me/saved-papers/import")).toHaveLength(1);
    expect(server.to("POST", "/me/mixes")[0]?.body).toEqual({
      papers: [{ paper_id: "a", read: true }, { paper_id: "b", read: false }],
    });
    expect(server.to("POST", "/me/interactions")[0]?.body).toMatchObject({
      events: [{ type: "less_like_this", paper_id: "b" }],
    });
    expect(server.to("PATCH", "/users/me")[0]?.body).toEqual({ mix_email: true });
    expect(Object.keys(localStorage).filter((key) => key.startsWith("academious:") && !key.includes("account"))).toEqual([]);
  });

  it("keeps everything on the device until the email is confirmed", async () => {
    guestWith(papers);
    signIn();
    const server = stubServer({ "GET /users/me": { ...reader, is_verified: false } });
    open("/mix");
    expect(await screen.findByText(/Open the link we emailed you/)).toBeInTheDocument();
    expect(server.calls.filter((call) => call.path.startsWith("/me/"))).toEqual([]);
    expect(localStorage.getItem("academious:mix:v1")).not.toBeNull();
  });
});
