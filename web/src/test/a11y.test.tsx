/**
 * Automated accessibility checks over every page.
 *
 * axe catches the mechanical violations: unlabelled controls, broken heading
 * order, list markup that is not a list. It cannot see colours here, because
 * these tests load no CSS, and it cannot say whether the product makes sense to
 * use, which is why the page tests look things up by role and name.
 */

import { screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { makeDetail, makePage, makeSummary } from "./factories";
import { draft, guestWith, mixPaper, open, reader, signIn, stubServer } from "./server";

const a = makeSummary({ id: "a", title: "A paper about graphs" });
const b = makeSummary({ id: "b", title: "Another paper", retraction_status: "retracted" });
const papers = [mixPaper(a), mixPaper(b)];
const mix = { id: "m-1", issued_at: "2026-10-08T08:00:00Z", window_days: 14, is_first: false, papers };
const next = { found: papers.slice(0, 1), needed: 3, sends_by: null, missed: papers };
const routes = {
  "GET /papers": makePage([a, b], { total: 100 }),
  "GET /search": { query: "graph", count: 2, limit: 20, results: [a, b].map((paper, n) => ({ rank: n + 1, paper })) },
  "GET /papers/a": makeDetail({ id: "a", retraction_status: "retracted", retraction_notice_url: "https://example.org/n" }),
  "POST /profiles/mix": { draft, papers, window_days: 90, issues: [] },
};
const account = {
  ...routes,
  "GET /users/me": reader,
  "GET /me/profile": draft,
  "GET /me/saved-papers": [{ paper: a, saved_at: "2026-10-08T08:00:00Z", read: false }],
  "GET /me/mixes": [{ id: "m-1", issued_at: mix.issued_at, is_first: false, paper_ids: ["a", "b"], unread: 1 }],
  "GET /me/mixes/m-1": mix,
};

async function audit() {
  const results = await axe.run(document.body, {
    // The page is rendered into a bare div, so rules about the whole document
    // report the test and not the site.
    rules: { region: { enabled: false } },
  });
  return results.violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.html) }));
}

describe("no detectable violations", () => {
  it.each([
    ["the landing page", "/", "The few new papers worth your time"],
    ["setup", "/welcome", "What do you work on?"],
    ["creating an account", "/signup", "Create your account"],
    ["signing in", "/signin", "Welcome back"],
    ["an unknown page", "/nowhere", "This page doesn’t exist"],
  ])("%s", async (_, path, title) => {
    stubServer(routes);
    open(path);
    await screen.findByRole("heading", { level: 1, name: title });
    expect(await audit()).toEqual([]);
  });

  it.each([
    ["a guest’s mix", "/mix", "Your first mix"],
    ["the reader", "/mix/read?paper=1", "Neural message passing on interaction graphs"],
    ["the end of a mix", "/mix/read?paper=end", "That’s the whole mix"],
    ["search", "/search?q=graph", "Search"],
    ["browsing", "/search", "Search"],
    ["a paper", "/papers/a", "Neural message passing on interaction graphs"],
    ["an empty saved list", "/saved", "Saved"],
  ])("%s", async (_, path, title) => {
    stubServer(routes);
    guestWith(papers);
    open(path);
    await screen.findByRole("heading", { level: 1, name: title });
    await screen.findAllByRole("link");
    expect(await audit()).toEqual([]);
  });

  it.each([
    ["the quiet screen", "/mix", "Your next mix isn’t ready yet"],
    ["previous mixes", "/mixes", "Previous mixes"],
    ["an old mix", "/mixes/m-1", "Thursday 8 October"],
    ["saved papers", "/saved", "Saved"],
    ["interests", "/interests", "Your interests"],
    ["the account", "/account", "Your account"],
  ])("%s", async (_, path, title) => {
    signIn();
    stubServer({ ...account, "GET /me/mix": { mix: { ...mix, papers: papers.map((item) => ({ ...item, read: true })) }, next } });
    open(path);
    await screen.findByRole("heading", { level: 1, name: title });
    expect(await audit()).toEqual([]);
  });
});
