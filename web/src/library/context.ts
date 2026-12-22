import { createContext, useContext } from "react";
import type { PaperSummary, SavedPaper, Vote } from "../api/types";
import type { DeviceMix } from "../lib/profileStorage";

export interface Library {
  /** True for a confirmed account. Otherwise everything stays on this device. */
  account: boolean;
  /** False until the account's saved papers are here and this device's have moved. */
  ready: boolean;
  saved: SavedPaper[];
  /** Set when the account's saved papers could not be loaded. */
  failed: boolean;
  reload(): void;
  isSaved(paperId: string): boolean;
  /** `mixId` ties the answer to the mix it came from, which is how it teaches. */
  toggleSaved(paper: PaperSummary, mixId?: string | null): void;
  putSaved(item: SavedPaper): void;
  removeSaved(paperId: string): void;
  /** `fallback` is what the server said, for a paper not answered this visit. */
  voteOn(paperId: string, fallback?: Vote | null): Vote | null;
  vote(paperId: string, vote: Vote | null, mixId?: string | null): void;
  deviceMix: DeviceMix | null;
  setDeviceMix(mix: DeviceMix | null): void;
  hasRead(paperId: string, mixId: string | null): boolean;
  markRead(paperId: string, mixId: string | null): void;
  /** What went wrong with the last change, in words, or null. */
  problem: string | null;
}

export const LibraryContext = createContext<Library | null>(null);

export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error("useLibrary needs a LibraryProvider above it");
  return library;
}
