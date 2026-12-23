/**
 * Loads a mix, wherever this reader's mixes are kept.
 *
 * With no id it is the latest one: from the account, or for a guest the one on
 * this device. Pages get the same shape either way and do not ask which.
 */

import { useCallback } from "react";
import { getLatestMix, getMix, startMixes } from "../api/client";
import type { ApiError } from "../api/errors";
import { ApiError as RequestError } from "../api/errors";
import type { MixPaper, NextMix } from "../api/types";
import { useLibrary } from "../library/context";
import { useRequest } from "./useRequest";

export interface LoadedMix {
  /** Null for the mix on this device, which no server has heard of. */
  id: string | null;
  issuedAt: string;
  isFirst: boolean;
  papers: MixPaper[];
}

export type MixState =
  | { status: "loading" }
  | { status: "error"; error: ApiError; retry: () => void }
  /** No interests yet, so nothing to make a mix from. */
  | { status: "no-interests" }
  | { status: "ready"; mix: LoadedMix | null; next: NextMix | null };

async function latest(signal: AbortSignal) {
  const answer = await getLatestMix(signal);
  // Neither a mix nor a search for one: this account has just been confirmed.
  if (answer.mix || answer.next) return answer;
  try {
    return await startMixes([]);
  } catch (cause: unknown) {
    if (cause instanceof RequestError && cause.status === 409) return null;
    throw cause;
  }
}

export function useMix(id?: string): MixState {
  const { account, ready, deviceMix, hasRead } = useLibrary();
  const run = useCallback(
    async (signal: AbortSignal) => (id ? { mix: await getMix(id, signal), next: null } : latest(signal)),
    [id],
  );
  const { state, retry } = useRequest(run, ready && account);

  if (!ready) return { status: "loading" };
  if (!account) {
    // Somebody else's link, or their own while signed out.
    if (id) return { status: "error", error: new RequestError("not_found", "Not found", { status: 404 }), retry };
    if (!deviceMix) return { status: "no-interests" };
    return {
      status: "ready",
      mix: { id: null, issuedAt: deviceMix.made_at, isFirst: true, papers: deviceMix.papers },
      next: null,
    };
  }
  if (state.status === "loading") return { status: "loading" };
  if (state.status === "error") return { status: "error", error: state.error, retry };
  if (state.data === null) return { status: "no-interests" };
  const { mix, next } = state.data;
  return {
    status: "ready",
    mix: mix && {
      id: mix.id,
      issuedAt: mix.issued_at,
      isFirst: mix.is_first,
      papers: mix.papers.map((item) => ({ ...item, read: item.read || hasRead(item.paper.id, mix.id) })),
    },
    next,
  };
}
