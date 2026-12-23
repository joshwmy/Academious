/**
 * What this reader keeps: saved papers, answers, and what they have read.
 *
 * One place for it, because a paper is shown by five different pages and a
 * bookmark pressed on one has to be pressed on all of them. It also hides where
 * things are kept. With a confirmed account that is the server; without one it is
 * this device, and saving works just the same. (It used to need an account
 * without saying so, and signed-out saves went nowhere anyone could see.)
 *
 * Changes show at once and are sent behind. If the server refuses, the change is
 * taken back and `problem` says so.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getPaper,
  listSavedPapers,
  markMixPaperRead,
  putSavedPaper,
  removeSavedPaper,
  sendInteractions,
} from "../api/client";
import { ApiError, isAbortError } from "../api/errors";
import type { PaperSummary, RecommendationInteraction, SavedPaper, Vote } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  loadDeviceMix,
  loadDeviceSaved,
  loadVotes,
  saveDeviceMix,
  saveDeviceSaved,
  saveVotes,
  type DeviceMix,
  type DeviceSaved,
} from "../lib/profileStorage";
import { carryOver } from "./carryOver";
import { LibraryContext, type Library } from "./context";

const DEVICE = "device";
const NOTHING_SAVED: SavedPaper[] = [];
const NO_VOTES: Record<string, Vote | null> = {};
const NOT_SENT = "We couldn’t save that. Check your connection and try again.";

interface Loaded {
  /** Whose papers these are. A render for anybody else is still loading. */
  owner: string;
  saved: SavedPaper[];
  failed: boolean;
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const owner = user?.is_verified ? user.id : DEVICE;
  const account = owner !== DEVICE;

  const [device, setDevice] = useState<DeviceSaved[]>(loadDeviceSaved);
  const [deviceMix, setMix] = useState<DeviceMix | null>(loadDeviceMix);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<{ owner: string; votes: Record<string, Vote | null> }>(
    () => ({ owner: DEVICE, votes: loadVotes() }),
  );
  const [readNow, setReadNow] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    void (async () => {
      // A part that would not move stays on the device for next time. It is no
      // reason to keep a reader from what is already in their account.
      await carryOver().catch(() => undefined);
      if (controller.signal.aborted) return;
      setDevice(loadDeviceSaved());
      setMix(loadDeviceMix());
      try {
        const saved = await listSavedPapers(controller.signal);
        setLoaded({ owner, saved, failed: false });
      } catch (cause: unknown) {
        if (!isAbortError(cause)) setLoaded({ owner, saved: [], failed: true });
      }
    })();
    return () => controller.abort();
  }, [account, owner, attempt]);

  const changeDevice = useCallback((edit: (saved: DeviceSaved[]) => DeviceSaved[]) => {
    setDevice((current) => {
      const next = edit(current);
      saveDeviceSaved(next);
      return next;
    });
  }, []);

  // Bookmarks from before the title was kept beside them.
  const nameless = account ? undefined : device.find((item) => item.paper === null)?.paper_id;
  useEffect(() => {
    if (!nameless) return;
    const controller = new AbortController();
    getPaper(nameless, controller.signal)
      .then((paper) =>
        changeDevice((current) =>
          current.map((item) => (item.paper_id === nameless ? { ...item, paper } : item)),
        ),
      )
      .catch((cause: unknown) => {
        if (!(cause instanceof ApiError && cause.kind === "not_found")) return;
        changeDevice((current) => current.filter((item) => item.paper_id !== nameless));
      });
    return () => controller.abort();
  }, [changeDevice, nameless]);

  const mine = account && loaded?.owner === owner ? loaded : null;
  const onDevice = useMemo<SavedPaper[]>(
    () => device.flatMap(({ paper, saved_at, read }) => (paper ? [{ paper, saved_at, read }] : [])),
    [device],
  );
  const saved = account ? (mine?.saved ?? NOTHING_SAVED) : onDevice;
  const savedIds = useMemo(
    () =>
      new Set(account ? saved.map((item) => item.paper.id) : device.map((item) => item.paper_id)),
    [account, saved, device],
  );

  // Answers belong to whoever gave them, so signing out must not leave them up.
  const votes = answers.owner === owner ? answers.votes : NO_VOTES;

  const change = useCallback(
    (edit: (saved: SavedPaper[]) => SavedPaper[]) => {
      setLoaded((current) =>
        current && current.owner === owner ? { ...current, saved: edit(current.saved) } : current,
      );
    },
    [owner],
  );

  /** Shows a change, sends it, and puts things back if the server refuses. */
  const send = useCallback(
    (apply: () => void, undo: () => void, request: () => Promise<unknown>) => {
      apply();
      setProblem(null);
      request().catch(() => {
        undo();
        setProblem(NOT_SENT);
      });
    },
    [],
  );

  const place = useCallback(
    (item: SavedPaper) => {
      const id = item.paper.id;
      if (!account) {
        changeDevice((current) => {
          const row = { paper_id: id, ...item };
          return current.some((other) => other.paper_id === id)
            ? current.map((other) => (other.paper_id === id ? row : other))
            : [...current, row].sort(newestFirst);
        });
        return;
      }
      change((current) => [...current.filter((other) => other.paper.id !== id), item].sort(newestFirst));
    },
    [account, change, changeDevice],
  );

  const drop = useCallback(
    (paperId: string) => {
      if (account) change((current) => current.filter((item) => item.paper.id !== paperId));
      else changeDevice((current) => current.filter((item) => item.paper_id !== paperId));
    },
    [account, change, changeDevice],
  );

  const putBack = useCallback(
    (paperId: string) => {
      const before = saved.find((item) => item.paper.id === paperId);
      return () => (before ? place(before) : drop(paperId));
    },
    [saved, place, drop],
  );

  const putSaved = useCallback(
    (item: SavedPaper) => {
      const id = item.paper.id;
      if (!account) place(item);
      else send(() => place(item), putBack(id), () => putSavedPaper(id, item.read));
    },
    [account, place, putBack, send],
  );

  const removeSaved = useCallback(
    (paperId: string) => {
      if (!account) drop(paperId);
      else send(() => drop(paperId), putBack(paperId), () => removeSavedPaper(paperId));
    },
    [account, drop, putBack, send],
  );

  const toggleSaved = useCallback(
    (paper: PaperSummary, mixId?: string | null) => {
      if (savedIds.has(paper.id)) {
        removeSaved(paper.id);
        return;
      }
      const item = { paper, saved_at: new Date().toISOString(), read: false };
      // The event saves the paper and also counts as wanting more like it.
      // Sending a plain save beside it could arrive last and undo a removal.
      if (!account) place(item);
      else {
        send(() => place(item), putBack(paper.id), () =>
          sendInteractions([event("save", paper.id, mixId)]),
        );
      }
    },
    [account, place, putBack, removeSaved, savedIds, send],
  );

  const vote = useCallback(
    (paperId: string, next: Vote | null, mixId?: string | null) => {
      const set = (value: Vote | null | undefined) =>
        setAnswers((current) => {
          const mine = current.owner === owner ? { ...current.votes } : {};
          if (value === undefined) delete mine[paperId];
          else mine[paperId] = value;
          return { owner, votes: mine };
        });
      if (!account) {
        set(next);
        const kept = loadVotes();
        if (next) kept[paperId] = next;
        else delete kept[paperId];
        saveVotes(kept);
        return;
      }
      const before = votes[paperId];
      const type =
        next === "more" ? "more_like_this" : next === "less" ? "less_like_this" : "clear_feedback";
      send(
        () => set(next),
        () => set(before),
        () => sendInteractions([event(type, paperId, mixId)]),
      );
    },
    [account, owner, send, votes],
  );

  const setDeviceMix = useCallback((mix: DeviceMix | null) => {
    saveDeviceMix(mix);
    setMix(mix);
  }, []);

  const markRead = useCallback((paperId: string, mixId: string | null) => {
    if (mixId === null) {
      setMix((current) => {
        if (!current) return current;
        const next = {
          ...current,
          papers: current.papers.map((item) =>
            item.paper.id === paperId ? { ...item, read: true } : item,
          ),
        };
        saveDeviceMix(next);
        return next;
      });
      return;
    }
    setReadNow((current) => new Set(current).add(`${mixId}/${paperId}`));
    // Being told later that a page they finished was not counted helps nobody.
    void markMixPaperRead(mixId, paperId).catch(() => undefined);
  }, []);

  const library = useMemo<Library>(
    () => ({
      account,
      ready: !loading && (!account || mine !== null),
      saved,
      failed: mine?.failed ?? false,
      reload: () => {
        setLoaded(null);
        setAttempt((value) => value + 1);
      },
      isSaved: (paperId) => savedIds.has(paperId),
      toggleSaved,
      putSaved,
      removeSaved,
      voteOn: (paperId, fallback = null) => {
        const answer = votes[paperId];
        return answer === undefined ? fallback : answer;
      },
      vote,
      deviceMix,
      setDeviceMix,
      hasRead: (paperId, mixId) =>
        mixId === null
          ? (deviceMix?.papers.some((item) => item.paper.id === paperId && item.read) ?? false)
          : readNow.has(`${mixId}/${paperId}`),
      markRead,
      problem,
    }),
    [
      account, loading, mine, saved, savedIds, toggleSaved, putSaved, removeSaved,
      votes, vote, deviceMix, setDeviceMix, readNow, markRead, problem,
    ],
  );

  return <LibraryContext.Provider value={library}>{children}</LibraryContext.Provider>;
}

function newestFirst(a: { saved_at: string }, b: { saved_at: string }): number {
  return b.saved_at.localeCompare(a.saved_at);
}

function event(
  type: RecommendationInteraction["type"],
  paperId: string,
  mixId?: string | null,
): RecommendationInteraction {
  return {
    event_id: crypto.randomUUID(),
    type,
    paper_id: paperId,
    occurred_at: new Date().toISOString(),
    ...(mixId ? { session_id: mixId.replaceAll("-", "") } : {}),
  };
}
