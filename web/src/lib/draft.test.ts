import { describe, expect, it } from "vitest";
import { EMPTY_DRAFT, addTopic, leaveOut, toggleField } from "./draft";

describe("editing interests", () => {
  it("adds a topic once, however it is capitalised", () => {
    const once = addTopic(EMPTY_DRAFT, "  Graph neural networks ").draft;
    const twice = addTopic(once, "graph neural networks");
    expect(twice.draft.interests).toEqual([{ text: "Graph neural networks", importance: "interested" }]);
    expect(twice.problem).toBeNull();
  });

  it("asks for more than a word before the server has to refuse it", () => {
    const { draft, problem } = addTopic(EMPTY_DRAFT, "AI");
    expect(draft.interests).toEqual([]);
    expect(problem).toMatch(/say a little more/i);
    expect(leaveOut(EMPTY_DRAFT, "AI").problem).toMatch(/say a little more/i);
  });

  it("stops at eight fields but can always take one away", () => {
    const full = { ...EMPTY_DRAFT, fields: ["a", "b", "c", "d", "e", "f", "g", "h"] };
    expect(toggleField(full, "i").problem).toMatch(/eight/i);
    expect(toggleField(full, "a").draft.fields).toHaveLength(7);
  });

  it("counts everything towards the total the server allows", () => {
    const draft = {
      ...EMPTY_DRAFT,
      fields: ["a", "b", "c", "d", "e", "f", "g", "h"],
      interests: Array.from({ length: 8 }, (_, n) => ({
        text: `topic number ${String(n)}`,
        importance: "interested" as const,
      })),
    };
    expect(addTopic(draft, "one more topic than fits").problem).toMatch(/16 interests/);
  });
});
