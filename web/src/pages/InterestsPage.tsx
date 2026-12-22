/**
 * What this reader follows, and a look at what that finds.
 *
 * Edits stay on the page until they are saved. The panel beside them asks the
 * server what the edited version would find, so a reader can see a change before
 * keeping it. It waits for a pause first: each look is a search.
 */

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { MAX_QUERY_LENGTH, getAccountProfile, makeFirstMix, saveAccountProfile, searchPapers } from "../api/client";
import { ApiError, isAbortError } from "../api/errors";
import type { FirstMix, Importance, PaperSummary, ProfileDraft } from "../api/types";
import { Icon } from "../components/Icon";
import { ErrorMessage, Loading } from "../components/States";
import { PaperTile, Tile, WaitingTile } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { useRequest } from "../hooks/useRequest";
import { useLibrary } from "../library/context";
import {
  EMPTY_DRAFT,
  EXPLORATION,
  FRESHNESS,
  IMPORTANCE,
  MAX_TOPIC_LENGTH,
  PUBLICATION,
  addExample,
  addTopic,
  hasInterests,
  leaveOut,
  toggleField,
} from "../lib/draft";
import { FIELDS, FIELD_LABELS } from "../lib/filters";
import { loadProfileDraft, saveProfileDraft } from "../lib/profileStorage";
import { tilesFor } from "../lib/tiles";
import "./InterestsPage.css";

const LOOK_AFTER_MS = 900;

async function storedDraft(signal: AbortSignal): Promise<ProfileDraft> {
  try {
    return await getAccountProfile(signal);
  } catch (cause: unknown) {
    if (cause instanceof ApiError && cause.status === 404) return EMPTY_DRAFT;
    throw cause;
  }
}

export function InterestsPage() {
  useDocumentTitle("Your interests");
  const { account, ready } = useLibrary();
  const { state, retry } = useRequest(storedDraft, ready && account);

  if (!ready || (account && state.status === "loading")) return <div className="page"><Loading label="Loading your interests" /></div>;
  if (account && state.status === "error") return <div className="page"><ErrorMessage error={state.error} onRetry={retry} /></div>;
  return <Editor initial={account ? (state.data ?? EMPTY_DRAFT) : (loadProfileDraft() ?? EMPTY_DRAFT)} />;
}

function Editor({ initial }: { initial: ProfileDraft }) {
  const { account, setDeviceMix } = useLibrary();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const look = useLook(draft);

  const edit = (next: ProfileDraft) => {
    setDraft(next);
    setDirty(true);
    setNote(null);
  };
  const attempt = ({ draft: next, problem }: { draft: ProfileDraft; problem: string | null }): boolean => {
    if (problem) {
      setNote({ text: problem, bad: true });
      return false;
    }
    if (next !== draft) edit(next);
    return true;
  };

  const save = async () => {
    if (!hasInterests(draft)) {
      setNote({ text: "Add a topic, a field or a paper first.", bad: true });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      // The server says whether these can be used before they replace the old
      // ones, and hands back its own tidied copy.
      const made = look.status === "ready" && look.draft === draft ? look.found : await makeFirstMix(draft);
      if (account) {
        await saveAccountProfile(made.draft);
        setNote({ text: "Saved. Your next mix will use these." });
        setDraft(made.draft);
        setDirty(false);
      } else {
        saveProfileDraft(made.draft);
        setDeviceMix({ made_at: new Date().toISOString(), papers: made.papers });
        void navigate("/mix");
      }
    } catch (cause: unknown) {
      setNote({ text: explain(cause), bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page__head">
        <h1>Your interests</h1>
        <p className="lead">These decide what goes in your mix.</p>
      </header>
      <div className="interests">
        <div className="interests__form">
          <Topics draft={draft} edit={edit} attempt={attempt} />
          <Fields draft={draft} attempt={attempt} />
          <Examples draft={draft} edit={edit} attempt={attempt} />
          <LeftOut draft={draft} edit={edit} attempt={attempt} />
          <Choices draft={draft} edit={edit} />
        </div>
        <aside className="interests__look" aria-label="What this finds">
          <h2>What this finds</h2>
          <Look look={look} />
          <p className="interests__small muted">
            {account ? "Changes apply from your next mix. This one stays as it is." : "Saving makes you a new mix from these."}
          </p>
          <button type="button" className="button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save interests"}</button>
          <p role="status" className={note?.bad ? "interests__small problem" : "interests__small muted"}>
            {note?.text ?? (dirty ? "You have changes to save." : "")}
          </p>
        </aside>
      </div>
    </div>
  );
}

function explain(cause: unknown): string {
  if (!(cause instanceof ApiError)) return "Something went wrong. Try again.";
  if (cause.kind === "invalid_request") return cause.message;
  if (cause.kind === "rate_limited") return "That’s a lot of changes at once. Wait a moment and try again.";
  if (cause.kind === "network") return "We can’t reach Academious. Check your connection.";
  return "That’s on our side. Try again in a moment.";
}

// --- the look ---------------------------------------------------------------

type LookState =
  | { status: "empty" | "waiting" }
  | { status: "ready"; draft: ProfileDraft; found: FirstMix }
  | { status: "failed"; reason: string };

function useLook(draft: ProfileDraft): LookState {
  const [done, setDone] = useState<{ draft: ProfileDraft; state: LookState } | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (!hasInterests(draft)) return;
    const controller = new AbortController();
    const wait = first.current ? 0 : LOOK_AFTER_MS;
    const timer = window.setTimeout(() => {
      first.current = false;
      makeFirstMix(draft, controller.signal)
        .then((found) => setDone({ draft, state: { status: "ready", draft, found } }))
        .catch((cause: unknown) => {
          if (!isAbortError(cause)) setDone({ draft, state: { status: "failed", reason: explain(cause) } });
        });
    }, wait);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft]);
  if (!hasInterests(draft)) return { status: "empty" };
  return done?.draft === draft ? done.state : { status: "waiting" };
}

function Look({ look }: { look: LookState }) {
  if (look.status === "empty") return <p className="muted">Add a topic or a field to see papers here.</p>;
  if (look.status === "failed") return <p className="muted">{look.reason}</p>;
  if (look.status !== "ready") {
    return (
      <ul className="interests__papers" aria-label="Looking for papers">
        {[0, 1, 2].map((n) => <li key={n}><WaitingTile /><span className="interests__blank" /></li>)}
      </ul>
    );
  }
  const { papers, issues } = look.found;
  const tiles = tilesFor(papers.map((item) => item.paper.id));
  return (
    <>
      {papers.length === 0 ? (
        <p className="muted">Nothing from the last 90 days is close enough. Try a broader topic, or add another.</p>
      ) : (
        <ul className="interests__papers">
          {papers.slice(0, 3).map(({ paper }, n) => (
            <li key={paper.id}><Tile index={tiles[n] ?? 0} className="turn-in" /><span>{paper.title}</span></li>
          ))}
        </ul>
      )}
      {issues.map((issue) => <p className="interests__small muted" key={issue.code + (issue.subject ?? "")}>{issue.message}</p>)}
    </>
  );
}

// --- the form ---------------------------------------------------------------

type Attempt = (edit: { draft: ProfileDraft; problem: string | null }) => boolean;
interface Part {
  draft: ProfileDraft;
  edit: (next: ProfileDraft) => void;
  attempt: Attempt;
}

function Section({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <section>
      <div className="interests__title"><h2>{title}</h2><p className="muted">{lead}</p></div>
      {children}
    </section>
  );
}

function AddForm({ label, onAdd }: { label: string; onAdd: (text: string) => boolean }) {
  const [text, setText] = useState("");
  return (
    <form className="interests__add" onSubmit={(event: FormEvent) => {
      event.preventDefault();
      if (onAdd(text)) setText("");
    }}>
      <input className="input" aria-label={label} placeholder={label} value={text} maxLength={MAX_TOPIC_LENGTH} autoComplete="off" onChange={(event) => setText(event.target.value)} />
      <button type="submit" className="button button--second button--square">Add</button>
    </form>
  );
}

function RemoveButton({ what, onClick }: { what: string; onClick: () => void }) {
  return <button type="button" className="icon-button" aria-label={`Remove ${what}`} onClick={onClick}><Icon name="close" /></button>;
}

function Topics({ draft, edit, attempt }: Part) {
  return (
    <Section title="Topics you follow" lead="Be specific, and say how much each one matters.">
      <AddForm label="Add a topic" onAdd={(text) => attempt(addTopic(draft, text))} />
      <ul className="interests__list">
        {draft.interests.map((interest, at) => (
          <li key={interest.text}>
            <span className="interests__name">{interest.text}</span>
            <select className="select" aria-label={`How much ${interest.text} matters`} value={interest.importance} onChange={(event) => edit({
              ...draft,
              interests: draft.interests.map((other, n) => (n === at ? { ...other, importance: event.target.value as Importance } : other)),
            })}>
              {IMPORTANCE.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
            </select>
            <RemoveButton what={interest.text} onClick={() => edit({ ...draft, interests: draft.interests.filter((_, n) => n !== at) })} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Fields({ draft, attempt }: { draft: ProfileDraft; attempt: Attempt }) {
  const [all, setAll] = useState(draft.fields.length === 0);
  return (
    <Section title="Fields" lead="Broad areas, so we know where to look.">
      <div className="chips" role="group" aria-label="Fields">
        {FIELDS.filter((field) => all || draft.fields.includes(field.slug)).map((field) => (
          <button key={field.slug} type="button" className="chip" aria-pressed={draft.fields.includes(field.slug)} onClick={() => attempt(toggleField(draft, field.slug))}>
            {FIELD_LABELS[field.slug]}
          </button>
        ))}
        <button type="button" className="text-button interests__all" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${String(FIELDS.length)} fields`}</button>
      </div>
    </Section>
  );
}

function Examples({ draft, edit, attempt }: Part) {
  const [finding, setFinding] = useState(false);
  return (
    <Section title="Papers that feel like your work" lead="We read the full abstract to understand what you mean.">
      <ul className="interests__list">
        {draft.example_papers.map((example) => (
          <li key={example.paper_id}>
            <PaperTile paperId={example.paper_id} />
            <span className="interests__paper">{example.label ?? "A paper you chose"}</span>
            <RemoveButton what={example.label ?? "this paper"} onClick={() => edit({ ...draft, example_papers: draft.example_papers.filter((other) => other !== example) })} />
          </li>
        ))}
      </ul>
      {finding ? (
        <PaperFinder chosen={draft.example_papers.map((example) => example.paper_id)} onAdd={(paper) => attempt(addExample(draft, paper))} />
      ) : (
        <button type="button" className="text-button" onClick={() => setFinding(true)}>Find a paper to add</button>
      )}
    </Section>
  );
}

function PaperFinder({ chosen, onAdd }: { chosen: string[]; onAdd: (paper: PaperSummary) => void }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const { state, retry } = useRequest(
    useCallback((signal: AbortSignal) => searchPapers({ q: query, limit: 5 }, signal), [query]),
    query !== "",
  );
  return (
    <div className="interests__finder">
      <form className="interests__add" role="search" aria-label="Find a paper" onSubmit={(event) => { event.preventDefault(); setQuery(text.trim()); }}>
        <input className="input" type="search" aria-label="Title, method or topic" placeholder="Title, method or topic" value={text} maxLength={MAX_QUERY_LENGTH} autoComplete="off" autoFocus onChange={(event) => setText(event.target.value)} />
        <button type="submit" className="button button--second button--square">Find</button>
      </form>
      {query === "" ? null : state.status === "loading" ? <p role="status" className="muted">Searching…</p> : state.status === "error" ? (
        <ErrorMessage error={state.error} onRetry={retry} />
      ) : state.data.results.length === 0 ? <p role="status" className="muted">No papers found. Try other words.</p> : (
        <ul className="interests__list" aria-label="Papers found">
          {state.data.results.map(({ paper }) => {
            const added = chosen.includes(paper.id);
            return (
              <li key={paper.id}>
                <PaperTile paperId={paper.id} />
                <span className="interests__paper">{paper.title}</span>
                <button type="button" className="text-button text-button--plain" disabled={added} onClick={() => onAdd(paper)}>
                  {added ? "Added" : "Add"}<span className="sr-only">: {paper.title}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function LeftOut({ draft, edit, attempt }: Part) {
  // Everything that counts against a paper, including what older versions of
  // this page let a reader add, so nothing works against them out of sight.
  const rows = [
    ...draft.negatives.map((item) => ({
      key: item.text, name: item.text,
      remove: () => edit({ ...draft, negatives: draft.negatives.filter((other) => other !== item) }),
    })),
    ...draft.negative_papers.map((item) => ({
      key: item.paper_id, name: `Papers like “${item.label ?? "one you turned down"}”`,
      remove: () => edit({ ...draft, negative_papers: draft.negative_papers.filter((other) => other !== item) }),
    })),
    ...draft.blocked_topics.map((topic) => ({
      key: `blocked-${topic}`, name: topic,
      remove: () => edit({ ...draft, blocked_topics: draft.blocked_topics.filter((other) => other !== topic) }),
    })),
  ];
  return (
    <Section title="Topics to leave out" lead="Only what you add here counts against a paper.">
      <AddForm label="Add a topic to leave out" onAdd={(text) => attempt(leaveOut(draft, text))} />
      <ul className="interests__list">
        {rows.map((row) => <li key={row.key}><span className="interests__name">{row.name}</span><RemoveButton what={row.name} onClick={row.remove} /></li>)}
      </ul>
    </Section>
  );
}

function Choices({ draft, edit }: { draft: ProfileDraft; edit: (next: ProfileDraft) => void }) {
  const { discovery } = draft;
  const set = (change: Partial<ProfileDraft["discovery"]>) => edit({ ...draft, discovery: { ...discovery, ...change } });
  return (
    <Section title="How your mix is chosen" lead="The balance between new, close and reviewed.">
      <div className="interests__choices">
        <Choice label="New or best match" value={discovery.freshness} options={FRESHNESS} onChange={(freshness) => set({ freshness })} />
        <Choice label="How far to look" value={discovery.exploration} options={EXPLORATION} onChange={(exploration) => set({ exploration })} />
        <Choice label="Stage" value={discovery.publication} options={PUBLICATION} onChange={(publication) => set({ publication })} />
      </div>
    </Section>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <label>
      {label}
      <select className="select" value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}
