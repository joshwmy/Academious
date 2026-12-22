import { describe, expect, it } from "vitest";
import { makeSummary } from "../test/factories";
import {
  abstractParagraphs,
  becauseText,
  countPapers,
  firstSentence,
  formatPublished,
  formatPublishedShort,
  sourceLine,
} from "./format";

const NOW = new Date("2026-08-25T12:00:00Z");

describe("dates", () => {
  it("are written the way the copy is", () => {
    const paper = makeSummary({ published_date: "2026-08-22" });
    expect(formatPublished(paper)).toBe("22 August 2026");
    expect(formatPublishedShort(paper, NOW)).toBe("22 Aug");
    expect(sourceLine({ ...paper, venue: "bioRxiv" }, NOW)).toBe("bioRxiv, 22 Aug");
  });

  it("say which year when it is not this one, or when it is all that is known", () => {
    expect(formatPublishedShort(makeSummary({ published_date: "2025-12-31" }), NOW)).toBe("31 Dec 2025");
    expect(formatPublished({ published_date: null, published_year: 2019 })).toBe("2019");
    expect(formatPublished({ published_date: null, published_year: null })).toBeNull();
  });
});

describe("why a paper is in a mix", () => {
  it.each([
    [{ kind: "stated", label: "microbial genomics" }, "Because you follow microbial genomics"],
    [{ kind: "field", label: "Medicine" }, "New in Medicine"],
    [{ kind: "paper", label: "A short title" }, "Similar to “A short title”"],
  ])("reads as a sentence for %o", (because, text) => {
    expect(becauseText({ because, is_outside: false })).toBe(text);
  });

  it("says so when it is none of the reader's interests", () => {
    expect(becauseText({ because: null, is_outside: true })).toBe("A step outside your interests");
  });
});

describe("abstracts", () => {
  const long = Array.from({ length: 9 }, (_, n) => `Sentence number ${String(n + 1)} is here.`).join(" ");

  it("are broken up without losing a word", () => {
    const paragraphs = abstractParagraphs(long);
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs.join(" ")).toBe(long);
  });

  it("are left alone when they are short", () => {
    expect(abstractParagraphs("One. Two. Three.")).toEqual(["One. Two. Three."]);
  });

  it("do not break after an abbreviation or an initial", () => {
    const text = "We study E. coli and others, e.g. Bacillus, following Smith et al. 2020. It works.";
    expect(firstSentence(text)).toBe(
      "We study E. coli and others, e.g. Bacillus, following Smith et al. 2020.",
    );
  });
});

it("counts papers in words", () => {
  expect([0, 1, 3, 13].map((n) => countPapers(n))).toEqual([
    "no papers", "one paper", "three papers", "13 papers",
  ]);
});
