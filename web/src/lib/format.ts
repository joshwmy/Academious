/**
 * Presentation helpers. No business logic: ranking, filtering and relevance all
 * belong to the backend, and nothing here recomputes any of them.
 */

import type { Author, MixPaper, PaperSummary, Topic } from "../api/types";

/** How many authors a card shows before collapsing to "and N others". */
const AUTHORS_SHOWN = 3;

export function formatAuthors(
  authors: Author[],
  limit: number = AUTHORS_SHOWN,
): { text: string; hiddenCount: number } {
  const names = authors.map((author) => author.name).filter((name) => name.trim() !== "");
  if (names.length === 0) return { text: "Unknown authors", hiddenCount: 0 };
  if (names.length <= limit) return { text: names.join(", "), hiddenCount: 0 };
  return {
    text: names.slice(0, limit).join(", "),
    hiddenCount: names.length - limit,
  };
}

/** "A. Ito, B. Ray, C. Osei and 4 others". */
export function authorLine(authors: Author[], max?: number): string {
  const { text, hiddenCount } = formatAuthors(authors, max);
  if (hiddenCount === 0) return text;
  return `${text} and ${String(hiddenCount)} ${hiddenCount === 1 ? "other" : "others"}`;
}

const LONG_DATE = { day: "numeric", month: "long", year: "numeric" } as const;
const SHORT_DATE = { day: "numeric", month: "short" } as const;

/**
 * Dates are written the way the rest of the copy is, in British English. A
 * reader's own locale would put "Aug 22" in the middle of an English sentence.
 */
function write(date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", timeZone ? { ...options, timeZone } : options)
    .format(date)
    .replace(",", "");
}

/**
 * A readable date, falling back to the year when only that is known.
 * Returns null when the record carries no date at all, so callers can omit the
 * element rather than render "Unknown".
 */
export function formatPublished(paper: Pick<PaperSummary, "published_date" | "published_year">) {
  return published(paper, () => LONG_DATE);
}

/** "22 Aug", with the year only when it is not this one. */
export function formatPublishedShort(
  paper: Pick<PaperSummary, "published_date" | "published_year">,
  now = new Date(),
): string | null {
  return published(paper, (date) =>
    date.getUTCFullYear() === now.getUTCFullYear() ? SHORT_DATE : { ...SHORT_DATE, year: "numeric" },
  );
}

function published(
  paper: Pick<PaperSummary, "published_date" | "published_year">,
  style: (date: Date) => Intl.DateTimeFormatOptions,
): string | null {
  if (paper.published_date) {
    const parsed = new Date(`${paper.published_date}T00:00:00Z`);
    // A publication date is a calendar day, not a moment, so no time zone may
    // move it to the day before.
    if (!Number.isNaN(parsed.getTime())) return write(parsed, style(parsed), "UTC");
  }
  if (paper.published_year) return String(paper.published_year);
  return null;
}

/** The day a mix came out, in the reader's own time: "Saturday 22 August". */
export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return write(date, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

const NUMBERS = [
  "no", "one", "two", "three", "four", "five", "six",
  "seven", "eight", "nine", "ten", "eleven", "twelve",
];

export function inWords(count: number): string {
  return NUMBERS[count] ?? count.toLocaleString("en-GB");
}

/** "three papers", "one paper", "no papers". */
export function countPapers(count: number, noun = "paper"): string {
  return `${inWords(count)} ${noun}${count === 1 ? "" : "s"}`;
}

export function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** Why a paper is here, as a sentence. */
export function becauseText(item: Pick<MixPaper, "because" | "is_outside">): string {
  if (item.is_outside || !item.because) return "A step outside your interests";
  const { kind, label } = item.because;
  if (kind === "field") return `New in ${label}`;
  if (kind === "paper") return `Similar to “${shorten(label, 70)}”`;
  return `Because you follow ${label}`;
}

/** The same reason in a word or two, for a line that also carries a date. */
export function becauseLabel(item: Pick<MixPaper, "because" | "is_outside">): string {
  if (item.is_outside || !item.because) return "Outside your interests";
  return item.because.kind === "paper" ? "Like a paper you chose" : capitalise(item.because.label);
}

function shorten(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, text.lastIndexOf(" ", limit))}…`;
}

/** "bioRxiv, 22 Aug". */
export function sourceLine(paper: PaperSummary, now = new Date()): string {
  return [paperProvenance(paper)?.label, formatPublishedShort(paper, now)].filter(Boolean).join(", ");
}

/** Whether anyone but the authors has checked this paper, or null if unknown. */
export function stageText(paper: Pick<PaperSummary, "is_preprint" | "is_peer_reviewed">): string | null {
  if (paper.is_peer_reviewed) return "Peer reviewed";
  return paper.is_preprint ? "Preprint, not yet peer reviewed" : null;
}

export function isFreeToRead(paper: Pick<PaperSummary, "open_access_status">): boolean {
  return paper.open_access_status !== "closed" && paper.open_access_status !== "unknown";
}

/** The first sentence of an abstract, or as much of it as there is. */
export function firstSentence(preview: string | null): string | null {
  const text = preview?.trim();
  if (!text) return null;
  return sentences(text)[0] ?? text;
}

/**
 * Breaks a long abstract into paragraphs of a few sentences.
 *
 * Abstracts arrive as one block, and twelve sentences without a break is the
 * thing that makes people stop reading them. Only the space between sentences
 * changes; no word is added, dropped or moved.
 */
export function abstractParagraphs(abstract: string): string[] {
  const given = abstract.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  return given.flatMap((block) => {
    const parts = sentences(block);
    if (parts.length <= 4) return [block];
    const size = Math.ceil(parts.length / Math.round(parts.length / 3));
    const paragraphs: string[] = [];
    for (let at = 0; at < parts.length; at += size) {
      paragraphs.push(parts.slice(at, at + size).join(" "));
    }
    return paragraphs;
  });
}

/** Ends that look like the end of a sentence and are not. */
const ABBREVIATION =
  /(?:\b(?:e\.g|i\.e|et al|cf|vs|ca|approx|resp|Fig|Figs|Eq|Eqs|No|Dr|St|sp|spp|subsp|var)|\b[A-Z])\.$/;

function sentences(text: string): string[] {
  const result: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[.?!]["”’)\]]?\s+(?=[A-Z0-9("“[])/g)) {
    const end = match.index + match[0].trimEnd().length;
    if (ABBREVIATION.test(text.slice(start, end))) continue;
    result.push(text.slice(start, end).trim());
    start = match.index + match[0].length;
  }
  const rest = text.slice(start).trim();
  if (rest) result.push(rest);
  return result;
}

/** The machine-readable value for a `<time datetime>` attribute. */
export function publishedDateTime(
  paper: Pick<PaperSummary, "published_date" | "published_year">,
): string | null {
  if (paper.published_date) return paper.published_date;
  if (paper.published_year) return String(paper.published_year);
  return null;
}

export interface IntegrityNotice {
  level: "danger" | "warning";
  /** For a list. */
  label: string;
  /** For the paper's own page. */
  title: string;
  description: string;
}

/**
 * How a paper's integrity status should be surfaced, or null when there is
 * nothing to say. A retracted paper must never render as ordinary metadata.
 */
export function integrityNotice(status: string): IntegrityNotice | null {
  switch (status) {
    case "retracted":
      return {
        level: "danger",
        label: "Retracted",
        title: "This paper has been retracted",
        description:
          "Don’t rely on its findings. The notice explains why it was withdrawn.",
      };
    case "concern":
      return {
        level: "warning",
        label: "Expression of concern",
        title: "There are concerns about this paper",
        description:
          "The journal has published an expression of concern. Its findings are disputed " +
          "or under investigation.",
      };
    case "corrected":
      return {
        level: "warning",
        label: "Corrected",
        title: "This paper has been corrected",
        description: "Read the correction alongside the original.",
      };
    default:
      return null;
  }
}

/**
 * Where a record came from, and what kind of record it is.
 *
 * `venue` carries a repository name for preprints ("arXiv", "bioRxiv") and a
 * journal name for published work, so one field answers both questions once the
 * preprint flag says which reading applies. This is the closest thing the
 * summary payload has to provenance: the source keys a paper was harvested
 * under live on `source_record` and are filterable but never returned, so the
 * card cannot claim more than the venue knows.
 *
 * The distinction is worth surfacing rather than printing as one more grey
 * metadata item. A preprint and a peer-reviewed paper are different kinds of
 * claim, and in a feed that is the judgement a reader makes before any other.
 */
export interface Provenance {
  /** `repository` for preprint servers, `journal` for published venues. */
  kind: "repository" | "journal";
  label: string;
}

export function paperProvenance(
  paper: Pick<PaperSummary, "venue" | "is_preprint">,
): Provenance | null {
  const venue = paper.venue?.trim();
  if (paper.is_preprint) {
    // A preprint with no named server is still a preprint, and saying so is
    // more use than saying nothing.
    return { kind: "repository", label: venue || "Preprint" };
  }
  if (venue) return { kind: "journal", label: venue };
  return null;
}

/**
 * The labelled topics worth showing, capped.
 *
 * Topics arrive from the upstream classifier and are uneven: some carry only an
 * identifier, some repeat, and a paper can be tagged with a dozen. A card shows
 * a few labelled ones or none - a row of eight chips stops being a signal and
 * becomes texture, and an unlabelled identifier tells a reader nothing at all.
 */
export function topicLabels(topics: Topic[], limit = 3): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const topic of topics) {
    const label = topic.label?.trim();
    if (!label) continue;
    const key = label.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
    if (labels.length === limit) break;
  }
  return labels;
}
