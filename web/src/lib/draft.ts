/**
 * Editing a set of interests before the server sees it.
 *
 * The server has the last word on what makes a usable profile
 * (`onboarding/draft.py`). The limits are repeated here only so a reader hears
 * about one while they are typing, not after pressing a button at the end.
 */

import type {
  ExplorationLevel,
  FreshnessLevel,
  Importance,
  ProfileDraft,
  PublicationStage,
} from "../api/types";

export const MAX_FIELDS = 8;
export const MAX_TOPICS = 12;
export const MAX_EXAMPLES = 8;
export const MAX_LEFT_OUT = 8;
export const MAX_TOTAL = 16;
export const MIN_TOPIC_LENGTH = 12;
export const MAX_TOPIC_LENGTH = 200;

export const IMPORTANCE: { value: Importance; label: string }[] = [
  { value: "core", label: "Core interest" },
  { value: "interested", label: "Interested" },
  { value: "occasional", label: "Occasionally interested" },
];
export const FRESHNESS: { value: FreshnessLevel; label: string }[] = [
  { value: "newest_first", label: "Mostly newest research" },
  { value: "balanced", label: "Balanced" },
  { value: "relevance_first", label: "Best match first" },
];
export const EXPLORATION: { value: ExplorationLevel; label: string }[] = [
  { value: "focused", label: "Stay close to my interests" },
  { value: "balanced", label: "Balanced discovery" },
  { value: "adventurous", label: "Show me adjacent topics" },
];
export const PUBLICATION: { value: PublicationStage; label: string }[] = [
  { value: "include_preprints", label: "Preprints included" },
  { value: "prefer_peer_reviewed", label: "Peer-reviewed preferred" },
  { value: "peer_reviewed_only", label: "Peer-reviewed only" },
];

export const EMPTY_DRAFT: ProfileDraft = {
  fields: [],
  interests: [],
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

export function hasInterests(draft: ProfileDraft): boolean {
  return draft.fields.length + draft.interests.length + draft.example_papers.length > 0;
}

function total(draft: ProfileDraft): number {
  return (
    draft.fields.length +
    draft.interests.length +
    draft.example_papers.length +
    draft.negatives.length +
    draft.negative_papers.length
  );
}

const FULL = `That’s ${String(MAX_TOTAL)} interests in all, the most we can use. Remove one to add another.`;

const same = (left: string, right: string) =>
  left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase();

type Edit = { draft: ProfileDraft; problem: string | null };

/** `problem` is null when the text was added, and when it was already there. */
export function addTopic(draft: ProfileDraft, raw: string): Edit {
  const text = raw.trim().slice(0, MAX_TOPIC_LENGTH);
  if (text === "" || draft.interests.some((interest) => same(interest.text, text))) {
    return { draft, problem: null };
  }
  const refuse = (problem: string): Edit => ({ draft, problem });
  if (text.length < MIN_TOPIC_LENGTH) {
    return refuse(`Say a little more than “${text}”. A few words find better papers than one.`);
  }
  if (draft.interests.length >= MAX_TOPICS) return refuse("Twelve topics is the most.");
  if (total(draft) >= MAX_TOTAL) return refuse(FULL);
  return {
    draft: { ...draft, interests: [...draft.interests, { text, importance: "interested" }] },
    problem: null,
  };
}

export function leaveOut(draft: ProfileDraft, raw: string): Edit {
  const text = raw.trim().slice(0, MAX_TOPIC_LENGTH);
  if (text === "" || draft.negatives.some((negative) => same(negative.text, text))) {
    return { draft, problem: null };
  }
  const refuse = (problem: string): Edit => ({ draft, problem });
  if (text.length < MIN_TOPIC_LENGTH) {
    return refuse(`Say a little more than “${text}”, so we don’t leave out too much.`);
  }
  if (draft.negatives.length >= MAX_LEFT_OUT) return refuse("Eight topics to leave out is the most.");
  if (total(draft) >= MAX_TOTAL) return refuse(FULL);
  return {
    draft: { ...draft, negatives: [...draft.negatives, { text, strength: "avoid" }] },
    problem: null,
  };
}

export function toggleField(draft: ProfileDraft, slug: string): Edit {
  if (draft.fields.includes(slug)) {
    return { draft: { ...draft, fields: draft.fields.filter((value) => value !== slug) }, problem: null };
  }
  if (draft.fields.length >= MAX_FIELDS) {
    return { draft, problem: "That’s eight, the most you can pick." };
  }
  if (total(draft) >= MAX_TOTAL) return { draft, problem: FULL };
  return { draft: { ...draft, fields: [...draft.fields, slug] }, problem: null };
}

export function addExample(draft: ProfileDraft, paper: { id: string; title: string }): Edit {
  if (draft.example_papers.some((example) => example.paper_id === paper.id)) {
    return { draft, problem: null };
  }
  if (draft.example_papers.length >= MAX_EXAMPLES) {
    return { draft, problem: "Eight papers is the most." };
  }
  if (total(draft) >= MAX_TOTAL) return { draft, problem: FULL };
  return {
    draft: {
      ...draft,
      example_papers: [
        ...draft.example_papers,
        { paper_id: paper.id, importance: "interested", label: paper.title.slice(0, MAX_TOPIC_LENGTH) },
      ],
    },
    problem: null,
  };
}
