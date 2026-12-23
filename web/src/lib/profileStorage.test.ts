import { describe, expect, it } from "vitest";
import type { ProfileDraft } from "../api/types";
import {
  clearProfileDraft,
  loadProfileDraft,
  loadDeviceSaved,
  loadVotes,
  saveDeviceSaved,
  saveProfileDraft,
} from "./profileStorage";

const draft: ProfileDraft = {
  fields: ["computer-science"],
  interests: [{ text: "recommendation systems", importance: "core", horizon: "long" }],
  example_papers: [],
  negatives: [],
  negative_papers: [],
  blocked_topics: [],
  discovery: {
    freshness: "balanced",
    exploration: "balanced",
    publication: "include_preprints",
  },
};

describe("profile storage", () => {
  it("round-trips a research profile and can forget it", () => {
    saveProfileDraft(draft);
    expect(loadProfileDraft()).toEqual(draft);
    clearProfileDraft();
    expect(loadProfileDraft()).toBeNull();
  });

  it("rejects malformed stored data instead of breaking the home page", () => {
    window.localStorage.setItem("academious:profile:v1", JSON.stringify({ interests: [] }));
    expect(loadProfileDraft()).toBeNull();
  });

  it("keeps bookmarks from before papers were kept with them", () => {
    localStorage.setItem("academious:bookmark:p1", "true");
    expect(loadDeviceSaved()).toMatchObject([{ paper_id: "p1", paper: null, read: false }]);
    saveDeviceSaved(loadDeviceSaved());
    expect(localStorage.getItem("academious:bookmark:p1")).toBeNull();
    expect(loadDeviceSaved()).toHaveLength(1);
  });

  it("ignores answers it does not recognise", () => {
    localStorage.setItem("academious:votes:v1", JSON.stringify({ a: "more", b: "maybe" }));
    expect(loadVotes()).toEqual({ a: "more" });
  });
});
