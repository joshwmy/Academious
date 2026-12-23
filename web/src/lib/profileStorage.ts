/**
 * What a reader without an account keeps on this device.
 *
 * Interests, their first mix, saved papers and answers. Nothing here is sent
 * anywhere until they have a confirmed account, and then `carryOver` moves it
 * across and empties this. Every write can fail (private windows, full storage)
 * and the page has to go on working when it does.
 */

import type { MixPaper, PaperSummary, ProfileDraft, Vote } from "../api/types";

const PROFILE_KEY = "academious:profile:v1";
const MIX_KEY = "academious:mix:v1";
const SAVED_KEY = "academious:saved:v1";
const VOTES_KEY = "academious:votes:v1";
const EMAIL_KEY = "academious:wants-mix-email";
/** One key per bookmark, holding no more than "true". Read once, then removed. */
const LEGACY_BOOKMARK = "academious:bookmark:";
/** A log of clicks that was kept and never used. */
const LEGACY_EVENTS = "academious:interactions:v1";

export interface DeviceMix {
  made_at: string;
  papers: MixPaper[];
}

export interface DeviceSaved {
  paper_id: string;
  /** Null for a bookmark from before summaries were kept with them. */
  paper: PaperSummary | null;
  saved_at: string;
  read: boolean;
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A private or storage-constrained browser can still use the current tab.
  }
}

export function loadProfileDraft(): ProfileDraft | null {
  const value = read(PROFILE_KEY);
  return isProfileDraft(value) ? value : null;
}

export function saveProfileDraft(draft: ProfileDraft): void {
  write(PROFILE_KEY, draft);
}

export function clearProfileDraft(): void {
  write(PROFILE_KEY, null);
}

export function loadDeviceMix(): DeviceMix | null {
  const value = read(MIX_KEY) as Partial<DeviceMix> | null;
  if (!value || typeof value !== "object" || !Array.isArray(value.papers)) return null;
  if (typeof value.made_at !== "string") return null;
  if (!value.papers.every((item) => typeof item?.paper?.id === "string")) return null;
  return value as DeviceMix;
}

export function saveDeviceMix(mix: DeviceMix | null): void {
  write(MIX_KEY, mix);
}

export function loadDeviceSaved(): DeviceSaved[] {
  const value = read(SAVED_KEY);
  const list = Array.isArray(value)
    ? (value as DeviceSaved[]).filter((item) => typeof item?.paper_id === "string")
    : [];
  const known = new Set(list.map((item) => item.paper_id));
  const legacy = legacyBookmarks().filter((id) => !known.has(id));
  return [
    ...list,
    ...legacy.map((paper_id) => ({
      paper_id,
      paper: null,
      saved_at: new Date(0).toISOString(),
      read: false,
    })),
  ];
}

export function saveDeviceSaved(saved: DeviceSaved[]): void {
  write(SAVED_KEY, saved.length > 0 ? saved : null);
  // Folded into the list above, so removing a paper has to remove it here too.
  try {
    for (const id of legacyBookmarks()) window.localStorage.removeItem(LEGACY_BOOKMARK + id);
    window.localStorage.removeItem(LEGACY_EVENTS);
  } catch {
    // See `write`.
  }
}

function legacyBookmarks(): string[] {
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(LEGACY_BOOKMARK))
      .map((key) => key.slice(LEGACY_BOOKMARK.length));
  } catch {
    return [];
  }
}

export function loadVotes(): Record<string, Vote> {
  const value = read(VOTES_KEY);
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, vote]) => vote === "more" || vote === "less"),
  ) as Record<string, Vote>;
}

export function saveVotes(votes: Record<string, Vote>): void {
  write(VOTES_KEY, Object.keys(votes).length > 0 ? votes : null);
}

/** Set during setup, before there is an address to send anything to. */
export function wantsMixEmail(): boolean {
  return read(EMAIL_KEY) === true;
}

export function setWantsMixEmail(wants: boolean): void {
  write(EMAIL_KEY, wants ? true : null);
}

function isProfileDraft(value: unknown): value is ProfileDraft {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ProfileDraft>;
  return (
    Array.isArray(candidate.fields) &&
    Array.isArray(candidate.interests) &&
    Array.isArray(candidate.example_papers) &&
    Array.isArray(candidate.negatives) &&
    Array.isArray(candidate.negative_papers) &&
    Array.isArray(candidate.blocked_topics) &&
    Boolean(candidate.discovery) &&
    typeof candidate.discovery?.freshness === "string" &&
    typeof candidate.discovery?.exploration === "string" &&
    typeof candidate.discovery?.publication === "string"
  );
}
