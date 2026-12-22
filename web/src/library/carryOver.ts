/**
 * Moves what a reader made without an account into the account.
 *
 * Runs whenever a confirmed reader's session starts, and does nothing if this
 * device holds nothing. Each part is cleared from the device only after the
 * server has it, so a connection lost half-way costs nothing and the next visit
 * carries on. What is already in the account always wins over what is here.
 */

import {
  getAccountProfile,
  importSavedPapers,
  saveAccountProfile,
  sendInteractions,
  setMixEmail,
  startMixes,
} from "../api/client";
import { ApiError } from "../api/errors";
import {
  clearProfileDraft,
  loadDeviceMix,
  loadDeviceSaved,
  loadProfileDraft,
  loadVotes,
  saveDeviceMix,
  saveDeviceSaved,
  saveVotes,
  setWantsMixEmail,
  wantsMixEmail,
} from "../lib/profileStorage";

const IMPORT_LIMIT = 500;

export async function carryOver(): Promise<void> {
  const draft = loadProfileDraft();
  if (draft) {
    try {
      await getAccountProfile();
    } catch (cause: unknown) {
      if (!(cause instanceof ApiError && cause.status === 404)) throw cause;
      await saveAccountProfile(draft);
    }
    clearProfileDraft();
  }

  const saved = loadDeviceSaved();
  if (saved.length > 0) {
    await importSavedPapers(
      saved.slice(0, IMPORT_LIMIT).map(({ paper_id, read }) => ({ paper_id, read })),
    );
    saveDeviceSaved([]);
  }

  const mix = loadDeviceMix();
  let kept: { id: string; papers: Set<string> } | null = null;
  if (mix) {
    try {
      const { mix: stored } = await startMixes(
        mix.papers.map((item) => ({ paper_id: item.paper.id, read: item.read })),
      );
      if (stored) kept = { id: stored.id, papers: new Set(stored.papers.map((item) => item.paper.id)) };
    } catch (cause: unknown) {
      // 409: this account has no interests yet, so it cannot have a mix.
      if (!(cause instanceof ApiError && cause.status === 409)) throw cause;
    }
    saveDeviceMix(null);
  }

  // One at a time: the server refuses a whole batch if one paper has left.
  for (const [paperId, vote] of Object.entries(loadVotes())) {
    await sendInteractions([
      {
        event_id: crypto.randomUUID(),
        type: vote === "more" ? "more_like_this" : "less_like_this",
        paper_id: paperId,
        occurred_at: new Date().toISOString(),
        ...(kept?.papers.has(paperId) ? { session_id: kept.id.replaceAll("-", "") } : {}),
      },
    ]).catch((cause: unknown) => {
      if (!(cause instanceof ApiError && cause.status === 404)) throw cause;
    });
  }
  saveVotes({});

  if (wantsMixEmail()) {
    await setMixEmail(true);
    setWantsMixEmail(false);
  }
}
