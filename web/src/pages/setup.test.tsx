/** Getting started, and looking after what you started with. */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { jsonError, jsonOk, makeSummary } from "../test/factories";
import { draft, guestWith, mixPaper, open, reader, signIn, stubServer } from "../test/server";

const first = mixPaper(makeSummary({ id: "a", title: "First paper" }));
const made = (call: { body: unknown }) => ({
  draft: (call.body as { draft: unknown }).draft,
  papers: [first],
  window_days: 90,
  issues: [],
});
const account = { "GET /users/me": reader, "GET /me/saved-papers": [], "GET /me/profile": draft };

beforeEach(() => {
  window.scrollTo = () => undefined;
});

describe("the landing page", () => {
  it("takes what was typed into setup", async () => {
    const user = userEvent.setup();
    stubServer({});
    const { where } = open("/");
    const box = await screen.findByRole("textbox", { name: "What do you study?" });
    await user.clear(box);
    await user.type(box, "protein folding");
    await user.click(screen.getByRole("button", { name: "Make my first mix" }));
    await waitFor(() => expect(where()).toBe("/welcome?topic=protein%20folding"));
    expect(await screen.findByRole("heading", { name: "What do you work on?" })).toBeInTheDocument();
  });

  it("changes the example, and says it is one", async () => {
    const user = userEvent.setup();
    stubServer({});
    open("/");
    await user.click(await screen.findByRole("button", { name: "Microbial genomics" }));
    expect(screen.getByRole("heading", { name: "A mix for microbial genomics" })).toBeInTheDocument();
    expect(screen.getByText(/An example made from sample papers/)).toBeInTheDocument();
  });

  it("steps aside for someone who already has a mix", async () => {
    stubServer({});
    guestWith([first]);
    const { where } = open("/");
    await screen.findByRole("heading", { name: "Your first mix" });
    expect(where()).toBe("/mix");
  });
});

describe("setup", () => {
  it("makes a first mix without an account", async () => {
    const user = userEvent.setup();
    const server = stubServer({ "POST /profiles/mix": made });
    const { where } = open("/welcome");
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    expect(screen.getByText("Pick at least one field.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Neuroscience" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("heading", { name: "Which topics do you follow?" })).toHaveFocus();
    // Left in the box, not added: it still counts.
    await user.type(screen.getByRole("textbox", { name: "Add a topic" }), "sleep and memory");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("radio", { name: /I’ll check myself/ }));
    await user.click(screen.getByRole("button", { name: "Show my mix" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Your first mix" })).toBeInTheDocument();
    expect(where()).toBe("/mix");
    expect(server.to("POST", "/profiles/mix")[0]?.body).toMatchObject({
      draft: { fields: ["neuroscience"], interests: [{ text: "sleep and memory" }] },
    });
  });

  it("asks for an account only from someone who wants emails, and remembers that they do", async () => {
    const user = userEvent.setup();
    let signedUp = false;
    const server = stubServer({
      "POST /profiles/mix": made,
      "GET /users/me": () => (signedUp ? jsonOk({ ...reader, is_verified: false }) : jsonError(401, "no")),
      "POST /auth/register": () => { signedUp = true; return reader; },
      "POST /auth/session/login": null,
    });
    const { where } = open("/welcome?topic=graph%20networks");
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("radio", { name: /Email me each new mix/ }));
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Keep your mix" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Sam");
    await user.type(screen.getByLabelText("Email"), "sam@example.org");
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(where()).toBe("/mix"));
    expect(server.to("POST", "/auth/register")[0]?.body).toMatchObject({ mix_email: true });
  });

  it("stays put and says why when a mix cannot be made", async () => {
    const user = userEvent.setup();
    stubServer({ "POST /profiles/mix": jsonError(500, "no") });
    open("/welcome?topic=graph%20networks");
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("button", { name: "Show my mix" }));
    expect(await screen.findByText(/We couldn’t make your mix just now/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show my mix" })).toBeEnabled();
  });
});

describe("interests", () => {
  it("saves an account's edits, and shows what they find first", async () => {
    signIn();
    const user = userEvent.setup();
    const server = stubServer({ ...account, "POST /profiles/mix": made, "PUT /me/profile": draft });
    open("/interests");
    const look = within(await screen.findByRole("complementary", { name: "What this finds" }));
    expect(await look.findByText("First paper")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Add a topic" }), "protein folding{Enter}");
    await user.selectOptions(screen.getByRole("combobox", { name: "How much protein folding matters" }), "core");
    expect(screen.getByText("You have changes to save.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save interests" }));
    expect(await screen.findByText("Saved. Your next mix will use these.")).toBeInTheDocument();
    expect(server.to("PUT", "/me/profile")[0]?.body).toMatchObject({
      interests: [{ text: "graph neural networks" }, { text: "protein folding", importance: "core" }],
    });
  });

  it("makes a guest a new mix", async () => {
    const user = userEvent.setup();
    stubServer({ "POST /profiles/mix": made });
    guestWith([]);
    const { where } = open("/interests");
    await user.type(await screen.findByRole("textbox", { name: "Add a topic to leave out" }), "survey papers{Enter}");
    await user.click(screen.getByRole("button", { name: "Save interests" }));
    await waitFor(() => expect(where()).toBe("/mix"));
    expect(await screen.findByRole("link", { name: "First paper" })).toBeInTheDocument();
    expect(localStorage.getItem("academious:profile:v1")).toContain("survey papers");
  });

  it("adds a paper found from the page", async () => {
    signIn();
    const user = userEvent.setup();
    stubServer({
      ...account,
      "POST /profiles/mix": made,
      "GET /search": { query: "x", count: 1, limit: 5, results: [{ rank: 1, paper: makeSummary({ id: "e", title: "Example paper" }) }] },
    });
    open("/interests");
    await user.click(await screen.findByRole("button", { name: "Find a paper to add" }));
    await user.type(screen.getByRole("searchbox"), "example{Enter}");
    await user.click(await screen.findByRole("button", { name: "Add: Example paper" }));
    expect(screen.getByRole("button", { name: "Remove Example paper" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Added: Example paper" })).toBeDisabled();
  });
});

describe("saved papers", () => {
  it("moves a paper to Read, and undoes it", async () => {
    const user = userEvent.setup();
    stubServer({});
    localStorage.setItem("academious:saved:v1", JSON.stringify([
      { paper_id: "a", paper: first.paper, saved_at: "2026-10-08T08:00:00Z", read: false },
    ]));
    open("/saved");
    await user.click(await screen.findByRole("button", { name: "Mark as read: First paper" }));
    expect(screen.getByRole("heading", { name: "Nothing waiting to be read" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read (1)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("link", { name: "First paper" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove: First paper" }));
    expect(localStorage.getItem("academious:saved:v1")).toBeNull();
  });

  it("does not call a failed request an empty list", async () => {
    signIn();
    stubServer({ ...account, "GET /me/saved-papers": jsonError(500, "no") });
    open("/saved");
    expect(await screen.findByRole("alert")).toHaveTextContent("We can’t load your saved papers");
  });
});

describe("the account", () => {
  it("turns emails off, and puts the switch back if that fails", async () => {
    signIn();
    const user = userEvent.setup();
    const server = stubServer({ ...account, "GET /users/me": { ...reader, mix_email: true }, "PATCH /users/me": jsonError(500, "no") });
    open("/account");
    await user.click(await screen.findByRole("switch", { name: "Email me each new mix", checked: true }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t change that");
    expect(server.to("PATCH", "/users/me")[0]?.body).toEqual({ mix_email: false });
    expect(screen.getByRole("switch")).toBeChecked();
  });

  it("asks before deleting anything", async () => {
    signIn();
    const user = userEvent.setup();
    const server = stubServer({ ...account, "DELETE /me/account": jsonError(500, "no") });
    open("/account");
    await user.click(await screen.findByRole("button", { name: "Delete account" }));
    expect(screen.getByRole("button", { name: "Keep my account" })).toHaveFocus();
    expect(server.to("DELETE", "/me/account")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Delete everything" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing has been removed");
  });

  it("stops the emails only when the button is pressed", async () => {
    const server = stubServer({ "POST /mix-email/stop": null });
    open("/emails/stop?token=abc");
    const button = await screen.findByRole("button", { name: "Stop these emails" });
    expect(server.calls.filter((call) => call.method === "POST")).toHaveLength(0);
    fireEvent.click(button);
    expect(await screen.findByRole("heading", { name: "We won’t email you about new mixes" })).toBeInTheDocument();
    expect(server.to("POST", "/mix-email/stop")[0]?.query.get("token")).toBe("abc");
  });

  it("confirms an email from its link, and explains an old one", async () => {
    stubServer({ "POST /auth/verify": reader });
    const view = open("/verify?token=abc");
    expect(await screen.findByRole("heading", { name: "Your email is confirmed" })).toBeInTheDocument();
    view.unmount();
    stubServer({ "POST /auth/verify": jsonError(400, "VERIFY_USER_BAD_TOKEN") });
    open("/verify?token=old");
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeInTheDocument();
  });

  it("keeps old addresses working", async () => {
    signIn();
    stubServer({ ...account, "POST /profiles/mix": made });
    const { where } = open("/profile");
    await screen.findByRole("heading", { name: "Your interests" });
    expect(where()).toBe("/interests");
  });
});
