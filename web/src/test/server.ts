/**
 * A stand-in for the API that answers by method and path.
 *
 * Anything a test did not plan for is a 404 it can see in `server.calls`, and
 * with no account set `/users/me` answers 401, which is how a guest looks.
 */

import { render } from "@testing-library/react";
import { createElement, useEffect } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";
import type { AccountUser, MixPaper, PaperSummary, ProfileDraft } from "../api/types";
import { App } from "../App";
import { ACCOUNT_SESSION_MARKER } from "../auth/session";
import { saveDeviceMix, saveProfileDraft } from "../lib/profileStorage";
import { jsonError, jsonOk } from "./factories";

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}

type Answer = Response | object | null | ((call: Call) => unknown);

export function stubServer(routes: Record<string, Answer>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, "http://api.test");
      const raw = init?.body;
      const call: Call = {
        method: init?.method ?? "GET",
        path: url.pathname,
        query: url.searchParams,
        body: typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw,
      };
      calls.push(call);
      const key = `${call.method} ${call.path}`;
      if (!(key in routes)) {
        return call.path === "/users/me" ? jsonError(401, "Unauthorized") : jsonError(404, "Not found");
      }
      const route = routes[key];
      const answer = await (typeof route === "function" ? (route as (call: Call) => unknown)(call) : route);
      if (answer instanceof Response) return answer.clone();
      return answer === null ? new Response(null, { status: 204 }) : jsonOk(answer);
    }),
  );
  return {
    calls,
    to: (method: string, path: string) =>
      calls.filter((call) => call.method === method && call.path === path),
  };
}

export const reader: AccountUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "reader@example.org",
  is_active: true,
  is_superuser: false,
  is_verified: true,
  display_name: "Reader",
  recommendation_data_consent: true,
  mix_email: false,
} as AccountUser;

export function signIn() {
  window.localStorage.setItem(ACCOUNT_SESSION_MARKER, "true");
}

export const draft: ProfileDraft = {
  fields: ["computer-science"],
  interests: [{ text: "graph neural networks", importance: "interested", horizon: "long" }],
  example_papers: [],
  negatives: [],
  negative_papers: [],
  blocked_topics: [],
  discovery: { freshness: "balanced", exploration: "balanced", publication: "include_preprints" },
};

export function mixPaper(paper: PaperSummary, overrides: Partial<MixPaper> = {}): MixPaper {
  return {
    paper,
    because: { kind: "stated", label: "graph neural networks" },
    is_outside: false,
    read: false,
    saved: false,
    vote: null,
    ...overrides,
  };
}

/** A guest who has been through setup. */
export function guestWith(papers: MixPaper[]) {
  saveProfileDraft(draft);
  saveDeviceMix({ made_at: "2026-10-08T08:00:00Z", papers });
}

let place = "";
function Where() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    place = pathname + search;
  }, [pathname, search]);
  return null;
}

export function open(path: string) {
  const view = render(
    createElement(MemoryRouter, { initialEntries: [path] }, createElement(App), createElement(Where)),
  );
  return { ...view, where: () => place };
}
